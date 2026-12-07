"""synQ data pipeline CLI.

  python run.py all --limit 20          # seed -> select -> enrich -> founders -> emails -> build
  python run.py rank --cv me.pdf --answers examples/answers.json --top 20

Each step writes data/stage/*.json, so steps can be rerun on their own. HTTP responses
are cached in data/cache, so reruns are free and never hit a site twice.
"""
from __future__ import annotations

import argparse
import json
import logging
import sys
import time

from synq_data import companies as comp_mod
from synq_data import config, contacts, emails, founders as fmod, press, store, verify, website, wikidata
from synq_data.gazetteer import add_dynamic_companies

log = logging.getLogger("synq")


def _save(name, obj):
    (config.STAGE / name).write_text(json.dumps(obj, indent=2, ensure_ascii=False), encoding="utf-8")


def _load(name, default=None):
    p = config.STAGE / name
    return json.loads(p.read_text(encoding="utf-8")) if p.exists() else default


def cmd_seed(args):
    pool = comp_mod.seed_manual() + comp_mod.seed_yc_oss()
    _save("companies_seed.json", pool)
    print(f"seeded {len(pool)} companies")


def cmd_select(args):
    pool = _load("companies_seed.json") or []
    chosen = comp_mod.select(pool, args.limit or None)
    _save("companies.json", chosen)
    print(f"selected {len(chosen)} companies (top by score)")


def _enrich_step(name, fn, companies, refresh):
    done = {r["company_id"]: r for r in (_load(name, []) if not refresh else [])}
    for i, c in enumerate(companies, 1):
        if c["id"] in done:
            continue
        t = time.time()
        try:
            done[c["id"]] = fn(c)
        except Exception as e:      # one bad site must not stop the run
            log.warning("%s failed for %s: %s", name, c["name"], e)
            continue
        print(f"  [{name.split('_')[1].split('.')[0]}] {i}/{len(companies)} {c['name']} ({time.time() - t:.1f}s)")
        _save(name, list(done.values()))
    return done


def cmd_enrich(args):
    companies = _load("companies.json") or []
    steps = args.only.split(",") if args.only else ["website", "contacts", "wikidata", "press"]
    if "website" in steps:
        _enrich_step("enrich_website.json", website.crawl, companies, args.refresh)
    if "contacts" in steps:
        web = {r["company_id"]: r for r in _load("enrich_website.json", [])}
        _enrich_step("enrich_contacts.json", lambda c: contacts.collect(c, (web.get(c["id"]) or {}).get("pages", [])),
                     companies, args.refresh)
    if "wikidata" in steps:
        _enrich_step("enrich_wikidata.json", wikidata.lookup, companies, args.refresh)
    if "press" in steps:
        _enrich_step("enrich_press.json", press.search, companies, args.refresh)


def cmd_founders(args):
    companies = _load("companies.json") or []
    add_dynamic_companies(c["name"] for c in _load("companies_seed.json", []))
    web = {r["company_id"]: r for r in _load("enrich_website.json", [])}
    wiki = {r["company_id"]: r for r in _load("enrich_wikidata.json", [])}
    prs = {r["company_id"]: r for r in _load("enrich_press.json", [])}
    cts = {r["company_id"]: r for r in _load("enrich_contacts.json", [])}
    out = []
    for c in companies:
        people = fmod.build_company_founders(c, web.get(c["id"]), wiki.get(c["id"]), prs.get(c["id"]), cts.get(c["id"]))
        out += fmod.finalize(c, people)
    review = fmod.write_review_csv(companies, out, contacts=cts)
    out = fmod.apply_curation(companies, out)
    _save("founders.json", out)
    with_facts = sum(1 for f in out if any(x["kind"] in ("education", "company") for x in f["facts"]))
    print(f"{len(out)} founders across {len({f['company_id'] for f in out})}/{len(companies)} companies; "
          f"{with_facts} with education/employer facts")
    print(f"review sheet: {review}  (copy rows into curation/founders.csv to fix/add/remove)")


def cmd_emails(args):
    companies = {c["id"]: c for c in _load("companies.json", [])}
    people = _load("founders.json", [])
    found = {r["company_id"]: r.get("entries", []) for r in _load("enrich_contacts.json", [])}
    # 1) learn each company's format once, from the person addresses it publishes
    patterns = {}
    for cid, c in companies.items():
        names = [p["name"] for p in people if p["company_id"] == cid]
        patterns[cid] = emails.infer_pattern(found.get(cid, []), names)
    # stage file keeps only the pattern, counts and source pages: no employee addresses
    _save("domain_patterns.json", [{"company_id": cid, "domain": companies[cid].get("domain"), **(pat or {})}
                                   for cid, pat in patterns.items() if pat])
    # 2) each founder: published -> verified -> learned pattern -> guess
    checkers = verify.available()
    print("verification:", ", ".join(checkers) if checkers else "none configured (see .env.example)")
    out = []
    # most-trusted founders first, so limited free verification credits go where they matter most
    for f in sorted(people, key=lambda p: -p.get("confidence", 0)):
        c = companies[f["company_id"]]
        out.append(emails.find(f, c, found.get(c["id"], []), patterns.get(c["id"])))
    print(f"paid verification checks used this run: {verify._api_calls} (budget {config.VERIFY_BUDGET})")
    _save("emails.json", out)
    by = {}
    for e in out:
        by[e["status"]] = by.get(e["status"], 0) + 1
    n_person = sum(1 for es in found.values() if any(e["kind"] == "person" for e in es))
    print(f"companies publishing a person address: {n_person}/{len(companies)}; "
          f"format learned for {sum(1 for p in patterns.values() if p)}")
    print("email status:", by)


def cmd_build(args):
    companies = _load("companies.json", [])
    people = _load("founders.json", [])
    mails = _load("emails.json", [])
    db, js = store.write(companies, people, mails)
    print(f"wrote {db} and {js}")


def cmd_import_founders(args):
    """Add hand-researched founders (CommonGround format) to curation/founders.csv as verified rows."""
    import csv
    src = json.loads(open(args.file, encoding="utf-8").read())
    path = config.CURATION / "founders.csv"
    rows = []
    if path.exists():
        with path.open(encoding="utf-8") as fh:
            rows = [r for r in csv.DictReader(line for line in fh if not line.startswith("#"))]
    have = {(r.get("company_id"), (r.get("founder_name") or "").lower()) for r in rows}
    seed = {c["id"]: c for c in _load("companies_seed.json", [])}
    added = 0
    for f in src:
        cid = "yc-" + f["company"]
        if cid not in seed or (cid, f["name"].lower()) in have:
            continue
        rows.append({"company_id": cid, "company_name": seed[cid]["name"], "founder_name": f["name"],
                     "role": f.get("title") or "Founder", "education": "; ".join(f.get("education") or []),
                     "past_companies": "; ".join(f.get("past_companies") or []), "skills": "",
                     "hometown": f.get("hometown") or "", "interests": "; ".join(f.get("interests") or []),
                     "bio": " ".join(x.rstrip(".") + "." for x in f.get("facts") or []),
                     "linkedin": f.get("linkedin") or "", "x": "", "email": "",
                     "source_url": " | ".join(f.get("sources") or []), "action": "add", "verified": "y"})
        added += 1
    with path.open("w", newline="", encoding="utf-8") as fh:
        fh.write("# Human corrections, applied on every run. Fill from data/stage/founders_review.csv.\n"
                 "# action: keep | add | remove. Lists separated by ;. verified=y when you checked the source yourself.\n"
                 "# source_url may hold several links separated by |.\n")
        w = csv.DictWriter(fh, fieldnames=fmod.REVIEW_COLUMNS, extrasaction="ignore")
        w.writeheader()
        w.writerows(rows)
    print(f"added {added} hand-researched founders to {path} ({len(rows)} curated rows in total)")


def cmd_report(args):
    """One row per founder with the full evidence trail: what we found, where, and how sure we are."""
    import csv
    companies = {c["id"]: c for c in _load("companies.json", [])}
    people = {f["id"]: f for f in _load("founders.json", [])}
    mails = _load("emails.json", [])
    path = config.OUT / "email_report.csv"
    cols = ["company", "domain", "founder", "founder_confidence", "founder_sources", "email", "status", "confidence",
            "how", "checks", "alternatives", "fallback"]
    with path.open("w", newline="", encoding="utf-8") as fh:
        w = csv.DictWriter(fh, fieldnames=cols)
        w.writeheader()
        for e in sorted(mails, key=lambda x: -x["confidence"]):
            f = people[e["founder_id"]]
            c = companies[f["company_id"]]
            w.writerow({"company": c["name"], "domain": c["domain"], "founder": f["name"],
                        "founder_confidence": f["confidence"], "founder_sources": " | ".join(f["sources"][:3]),
                        "email": e["email"] or "", "status": e["status"], "confidence": e["confidence"],
                        "how": e["method"], "checks": "; ".join(f"{k['address']}={k['verdict']} ({k['by']})"
                                                               for k in e.get("checks", [])),
                        "alternatives": ", ".join(e["alternatives"]),
                        "fallback": (f"{e['fallback']['email']} ({e['fallback']['confidence']})" if e.get("fallback") else "")})
    by = {}
    for e in mails:
        by[e["status"]] = by.get(e["status"], 0) + 1
    expected = sum(e["confidence"] for e in mails)
    print(f"{len(mails)} founders across {len({f['company_id'] for f in people.values()})}/{len(companies)} companies")
    print("by status:", by)
    print(f"expected correct addresses (sum of confidence): {expected:.1f} of {len(mails)}")
    print(f"companies with a founders@-style inbox: "
          f"{len({people[e['founder_id']]['company_id'] for e in mails if e.get('founders_inbox')})}")
    print(f"report: {path}")


def cmd_export_web(args):
    """Write web/data/gazetteer.json and web/data/seed.json for the Next.js app."""
    import re
    import sqlite3
    from pathlib import Path
    from synq_data import gazetteer as G
    from synq_data.rank import _company_sectors

    out_dir = Path(args.out)
    out_dir.mkdir(parents=True, exist_ok=True)
    seed_names = [c["name"] for c in _load("companies_seed.json", [])]
    add_dynamic_companies(seed_names)

    def dump(gaz):
        return [{"canon": c, "group": g, "src": pat.pattern, "i": bool(pat.flags & re.I), "len": n}
                for c, g, pat, n in gaz.entries]
    gaz = {"colleges": dump(G.COLLEGES), "companies": dump(G.COMPANIES), "skills": dump(G.SKILLS),
           "cities": G.CITY_ALIASES}
    (out_dir / "gazetteer.json").write_text(json.dumps(gaz, ensure_ascii=False), encoding="utf-8")

    con = sqlite3.connect(config.DB_PATH)
    con.row_factory = sqlite3.Row
    startups = []
    for r in con.execute("SELECT * FROM companies"):
        c = dict(r)
        c["tags"] = json.loads(c.get("tags") or "[]")
        c["is_hiring"] = bool(c["is_hiring"])
        c["sectors"] = sorted(_company_sectors(c))
        startups.append({k: c.get(k) for k in ("id", "name", "website", "domain", "one_liner", "description",
                                                "industry", "tags", "batch", "team_size", "is_hiring", "city",
                                                "sectors")})
    con.close()
    keep_email = ("email", "status", "confidence", "method", "mx_provider", "catch_all", "alternatives",
                  "checks", "pattern_evidence", "founders_inbox", "fallback")
    founders = []
    for f in store.load_export():
        founders.append({"id": f["id"], "startup_id": f["company_id"], "name": f["name"], "role": f["role"],
                         "bio": f["bio"], "linkedin": f["linkedin"], "sources": f["sources"],
                         "facts": [{k: x.get(k) for k in ("kind", "value", "group", "evidence", "source")}
                                   for x in f["facts"]],
                         "confidence": f["confidence"], "verified": f["verified"],
                         "email": {k: (f.get("email") or {}).get(k) for k in keep_email}})
    (out_dir / "seed.json").write_text(json.dumps({"startups": startups, "founders": founders}, ensure_ascii=False),
                                       encoding="utf-8")
    print(f"wrote {out_dir / 'gazetteer.json'} and {out_dir / 'seed.json'}: "
          f"{len(startups)} startups, {len(founders)} founders")


def cmd_all(args):
    for fn in (cmd_seed, cmd_select, cmd_enrich, cmd_founders, cmd_emails, cmd_build):
        print(f"== {fn.__name__[4:]}")
        fn(args)


def cmd_rank(args):
    from synq_data.profile import build_profile, load_answers
    from synq_data.rank import rank

    add_dynamic_companies(c["name"] for c in _load("companies_seed.json", []))
    profile = build_profile(args.cv, load_answers(args.answers))
    results = rank(profile, store.load_export(), args.top)
    (config.OUT / "ranked.json").write_text(json.dumps({"profile": profile, "results": results}, indent=2,
                                                       ensure_ascii=False), encoding="utf-8")
    print("profile:", {k: [x["value"] for x in profile[k]] for k in ("education", "companies", "skills", "sectors")})
    for i, r in enumerate(results, 1):
        email = (r["email"] or {}).get("email") or "-"
        print(f"{i:>2}. {r['score']:>5}  {r['name']} ({r['role']}, {r['company']})  <{email}>\n      {r['connection']}")
    print(f"\nfull output: {config.OUT / 'ranked.json'}")


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("-v", "--verbose", action="store_true")
    sub = ap.add_subparsers(dest="cmd", required=True)
    for name in ("seed", "select", "enrich", "founders", "emails", "build", "report", "all"):
        p = sub.add_parser(name)
        p.add_argument("--limit", type=int, default=0, help="number of companies to select (default SELECT_TOP)")
        p.add_argument("--refresh", action="store_true", help="redo enrichment even if already done")
        p.add_argument("--only", default="", help="enrich: comma list of website,contacts,wikidata,press")
    p = sub.add_parser("export-web")
    p.add_argument("--out", default=str(config.ROOT.parent / "web" / "data"))
    p = sub.add_parser("import-founders")
    p.add_argument("file", help="JSON list of hand-researched founders (CommonGround format)")
    p = sub.add_parser("rank")
    p.add_argument("--cv", help="path to CV (.pdf or .txt)")
    p.add_argument("--answers", help="path to answers JSON (see examples/answers.json)")
    p.add_argument("--top", type=int, default=20)
    args = ap.parse_args(argv)
    logging.basicConfig(level=logging.INFO if args.verbose else logging.WARNING, format="%(name)s: %(message)s")
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    globals()[f"cmd_{args.cmd.replace('-', '_')}"](args)


if __name__ == "__main__":
    main()
