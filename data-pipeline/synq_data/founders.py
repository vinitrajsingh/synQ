"""Step 4: merge website + Wikidata + press into one founder record each, extract grounded
facts, and apply the human curation file (add / fix / remove founders)."""
from __future__ import annotations

import csv
import difflib
import logging
import re
import unicodedata

from . import config, llm
from .companies import slugify
from .extract import extract_facts, merge_facts
from .gazetteer import COLLEGES, COMPANIES

log = logging.getLogger("synq.founders")

SOURCE_CONF = {"manual": 0.95, "website": 0.8, "wikidata": 0.8, "press": 0.5, "company-address": 0.7}
REVIEW_COLUMNS = ["company_id", "company_name", "founder_name", "role", "education", "past_companies", "skills",
                  "hometown", "interests", "bio", "linkedin", "x", "email", "source_url", "action", "verified"]


def norm_name(n: str) -> str:
    n = unicodedata.normalize("NFKD", n).encode("ascii", "ignore").decode()
    n = re.sub(r"^(dr|mr|ms|mrs)\.?\s+", "", n.strip(), flags=re.I)
    return re.sub(r"[^a-z ]", "", n.lower()).strip()


def same_person(a: str, b: str) -> bool:
    a, b = norm_name(a), norm_name(b)
    if a == b:
        return True
    ta, tb = a.split(), b.split()
    if ta and tb and ta[-1] == tb[-1] and ta[0][:1] == tb[0][:1]:
        return True
    short, long_ = sorted((ta, tb), key=len)
    if len(short) >= 2 and long_[:len(short)] == short:      # "Manas Kumar" vs "Manas Kumar Verma"
        return True
    return difflib.SequenceMatcher(None, a, b).ratio() >= 0.88


def _canon(value: str, gaz):
    hits = gaz.find(value)
    return (hits[0][0], hits[0][1]) if hits else (value, "other")


def _upsert(people: list, name: str, source_type: str) -> dict:
    for p in people:
        if same_person(p["name"], name):
            if source_type not in p["source_types"]:
                p["source_types"].append(source_type)
            if len(name) > len(p["name"]) and source_type != "press":
                p["name"] = name
            return p
    p = {"name": name, "role": "", "bio": "", "linkedin": None, "x": None, "source_types": [source_type],
         "sources": [], "facts": [], "press_mentions": 0, "verified": False, "manual_email": None}
    people.append(p)
    return p


def _address_matches(name: str, entries) -> dict | None:
    """A person address the company itself publishes (site or DNS) that this name produces."""
    from .emails import pattern_for
    for e in entries or []:
        if e.get("kind") == "person" and pattern_for(e["email"].split("@")[0], name) not in (None, "{last}"):
            return e
    return None


def build_company_founders(company, web, wiki, press, contacts=None):
    people: list[dict] = []
    entries = (contacts or {}).get("entries", [])
    for f in (web or {}).get("founders", []):
        p = _upsert(people, f["name"], "website")
        p["role"] = p["role"] or f.get("role", "")
        p["bio"] = f.get("bio") or p["bio"]
        p["linkedin"] = p["linkedin"] or f.get("linkedin")
        p["sources"].append(f["source"])
    for f in (wiki or {}).get("founders", []):
        p = _upsert(people, f["name"], "wikidata")
        p["role"] = p["role"] or f.get("role", "")
        p["linkedin"] = p["linkedin"] or f.get("linkedin")
        p["sources"].append(f["source"])
        for e in f.get("education", []):
            v, g = _canon(e, COLLEGES)
            p["facts"].append({"kind": "education", "value": v, "group": g, "evidence": f"Wikidata: educated at {e}",
                               "source": f["source"], "source_type": "wikidata"})
        for e in f.get("employers", []):
            v, g = _canon(e, COMPANIES)
            if v.lower() != company["name"].lower():
                p["facts"].append({"kind": "company", "value": v, "group": g, "evidence": f"Wikidata: employer {e}",
                                   "source": f["source"], "source_type": "wikidata"})
    # press: a name seen only in the press needs two independent mentions
    counts: dict[str, list] = {}
    for c in (press or {}).get("candidates", []):
        key = next((k for k in counts if same_person(k, c["name"])), c["name"])
        counts.setdefault(key, []).append(c["source"])
    # ... or one mention plus the company's own address for that name (e.g. press "Ishan Sharma, co-founder"
    # and DMARC reports going to ishan@cardboard.ai): two independent sources.
    for name, srcs in counts.items():
        known = any(same_person(p["name"], name) for p in people)
        corroborated = _address_matches(name, entries)
        if known or len(set(srcs)) >= 2 or corroborated:
            p = _upsert(people, name, "press")
            p["press_mentions"] += len(set(srcs))
            p["sources"].extend(s for s in srcs if s not in p["sources"])
            if corroborated and not known and len(set(srcs)) < 2:
                p["source_types"].append("company-address")
                p["sources"].append(corroborated["source"])

    # facts from free text: bio + press sentences that name this person
    sentences = [(s, a["url"]) for a in (press or {}).get("articles", []) for s in a.get("sentences", [])]
    for p in people:
        last = p["name"].split()[-1]
        bio_facts = extract_facts(p["bio"], source=(p["sources"] or [company["website"]])[0], source_type="website",
                                  exclude_companies=[company["name"]])
        press_facts = []
        for s, url in sentences:
            if p["name"] in s or re.search(rf"\b{re.escape(last)}\b", s):
                press_facts += extract_facts(s, source=url, source_type="press", exclude_companies=[company["name"]],
                                             kinds=("education", "company"))
        llm_facts = llm.extract(p["name"], company["name"], p["bio"] + "\n" +
                                "\n".join(s for s, _ in sentences if p["name"] in s), company["website"])
        p["facts"] = merge_facts(p["facts"], bio_facts, press_facts, llm_facts)
    return people


def _confidence(p) -> float:
    base = max(SOURCE_CONF.get(s, 0.4) for s in p["source_types"])
    return round(min(0.98, base + 0.07 * (len(p["source_types"]) - 1)), 2)


def finalize(company, people):
    out = []
    for p in people:
        out.append({
            "id": f"{company['id']}:{slugify(p['name'])}", "company_id": company["id"], "name": p["name"],
            "role": p["role"] or "Founder", "bio": p["bio"], "linkedin": p["linkedin"], "x": p["x"],
            "city": company.get("city"), "source_types": p["source_types"], "sources": list(dict.fromkeys(p["sources"])),
            "facts": p["facts"], "confidence": _confidence(p), "verified": p["verified"],
            "manual_email": p["manual_email"],
        })
    return out


# ---------------------------------------------------------------------------- curation
def write_review_csv(companies, founders, path=None, contacts=None):
    """A spreadsheet a human can skim in ~10 min per 50 founders: fix, add, or remove."""
    path = path or config.STAGE / "founders_review.csv"
    by_id = {c["id"]: c for c in companies}
    with path.open("w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=REVIEW_COLUMNS)
        w.writeheader()
        for fd in founders:
            facts = fd["facts"]
            w.writerow({
                "company_id": fd["company_id"], "company_name": by_id[fd["company_id"]]["name"],
                "founder_name": fd["name"], "role": fd["role"],
                "education": "; ".join(x["value"] for x in facts if x["kind"] == "education"),
                "past_companies": "; ".join(x["value"] for x in facts if x["kind"] == "company"),
                "skills": "; ".join(x["value"] for x in facts if x["kind"] == "skill"),
                "bio": fd["bio"][:300], "linkedin": fd["linkedin"] or "", "x": fd["x"] or "", "email": "",
                "source_url": (fd["sources"] or [""])[0], "action": "keep", "verified": "",
            })
        for c in companies:                   # companies with no founder found: a row to fill in by hand
            if not any(fd["company_id"] == c["id"] for fd in founders):
                seen = [e["email"] for e in (contacts or {}).get(c["id"], {}).get("entries", []) if e["kind"] == "person"]
                w.writerow({"company_id": c["id"], "company_name": c["name"], "action": "add",
                            "bio": ("Addresses this company publishes (site/DNS): " + ", ".join(seen)) if seen else ""})
    return path


def apply_curation(companies, founders):
    path = config.CURATION / "founders.csv"
    if not path.exists():
        return founders
    by_id = {c["id"]: c for c in companies}
    with path.open(encoding="utf-8") as f:
        rows = [r for r in csv.DictReader(line for line in f if not line.startswith("#"))]
    for r in rows:
        cid, name = (r.get("company_id") or "").strip(), (r.get("founder_name") or "").strip()
        if cid not in by_id or not name:
            continue
        existing = next((fd for fd in founders if fd["company_id"] == cid and same_person(fd["name"], name)), None)
        if (r.get("action") or "").strip().lower() == "remove":
            if existing:
                founders.remove(existing)
            continue
        if not existing:
            existing = finalize(by_id[cid], [_upsert([], name, "manual")])[0]
            founders.append(existing)
        srcs = [x.strip() for x in (r.get("source_url") or "").split("|") if x.strip()] or ["manual"]
        src = srcs[0]
        for col, kind, gaz in (("education", "education", COLLEGES), ("past_companies", "company", COMPANIES),
                               ("skills", "skill", None), ("hometown", "hometown", None),
                               ("interests", "interest", None)):
            vals = [v.strip() for v in (r.get(col) or "").split(";") if v.strip()]
            if not vals:
                continue
            existing["facts"] = [x for x in existing["facts"] if x["kind"] != kind]   # human list replaces
            for v in vals:
                canon, group = _canon(v, gaz) if gaz else (v, kind)
                existing["facts"].append({"kind": kind, "value": canon, "group": group, "evidence": f"Curated: {v}",
                                          "source": src, "source_type": "manual", "sources": [src]})
        for col in ("role", "bio", "linkedin", "x"):
            if (r.get(col) or "").strip():
                existing[col] = r[col].strip()
        if (r.get("email") or "").strip():
            existing["manual_email"] = r["email"].strip().lower()
        if "manual" not in existing["source_types"]:
            existing["source_types"].append("manual")
        for x in srcs:
            if x not in existing["sources"]:
                existing["sources"].append(x)
        existing["verified"] = (r.get("verified") or "").strip().lower() in {"y", "yes", "1", "true"}
        existing["confidence"] = 0.98 if existing["verified"] else max(existing["confidence"], 0.9)
    return founders
