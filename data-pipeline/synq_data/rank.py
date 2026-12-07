"""Rank founders for one user. Every point of score comes with a human-readable reason and
the evidence behind it, so the email writer can only use real, shared facts."""
from __future__ import annotations

import re

from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

from . import config
from .extract import extract_facts

FAMILIES = {"IIT", "IIM", "NIT", "IIIT", "BITS"}
ENGINEERING = {"engineering", "data", "ml", "ai", "backend", "frontend", "fullstack", "full-stack", "devops"}
BUSINESS = {"product", "design", "growth", "business", "marketing", "sales", "operations", "strategy", "finance"}


def _company_text(c: dict) -> str:
    return " ".join([c.get("name", ""), c.get("one_liner", ""), c.get("description", ""), c.get("industry", ""),
                     c.get("subindustry", ""), " ".join(c.get("tags") or [])])


def _company_sectors(c: dict) -> set[str]:
    facts = extract_facts(_company_text(c), source="", source_type="company", kinds=("sector",))
    return {f["value"] for f in facts}


def _shared_terms(vec, a_row, b_row, k=3):
    a, b = a_row.toarray()[0], b_row.toarray()[0]
    prod = a * b
    idx = prod.argsort()[::-1][:k]
    names = vec.get_feature_names_out()
    return [names[i] for i in idx if prod[i] > 0]


def _role_score(role: str, user_roles: list[str]) -> float:
    r = role.lower()
    is_tech = bool(re.search(r"\bcto\b|tech|engineering", r))
    is_biz = bool(re.search(r"\bceo\b|\bcoo\b|\bcpo\b|business|operations|product", r))
    if any(u in ENGINEERING for u in user_roles):
        return 1.0 if is_tech else 0.5
    if any(u in BUSINESS for u in user_roles):
        return 1.0 if is_biz else 0.5
    return 0.5


def _norm(t: str) -> str:
    return re.sub(r"[^a-z0-9 ]", " ", (t or "").lower()).strip()


def _interest_match(mine: list[str], theirs: list[dict]):
    """'chess' matches 'competitive chess'; whole words only."""
    for f in theirs:
        a = _norm(f["value"])
        for m in mine:
            b = _norm(m)
            if a and b and (re.search(rf"{re.escape(b)}", a) or re.search(rf"{re.escape(a)}", b)):
                return f
    return None


def rank(profile: dict, founders: list[dict], top: int | None = None) -> list[dict]:
    if not founders:
        return []
    W = config.RANK_WEIGHTS
    companies = {f["company"]["id"]: f["company"] for f in founders}
    cids = list(companies)
    docs = [_company_text(companies[c]) for c in cids]
    user_text = " ".join([profile.get("match_text", "")] + [s["value"] for s in profile["skills"] + profile["sectors"]])
    vec = TfidfVectorizer(stop_words="english", ngram_range=(1, 2), sublinear_tf=True, min_df=1)
    X = vec.fit_transform(docs + [user_text])
    sims = cosine_similarity(X[:-1], X[-1]).ravel()
    max_sim = max(sims.max(), 1e-9)
    fit_by_company = {cid: (sims[i] / max_sim, i) for i, cid in enumerate(cids)}
    sectors_by_company = {cid: _company_sectors(companies[cid]) for cid in cids}

    u_edu = {e["value"]: e for e in profile["education"]}
    u_fam = {e["group"]: e["value"] for e in profile["education"] if e["group"] in FAMILIES}
    u_cos = {c["value"]: c for c in profile["companies"]}
    u_sectors = {s["value"] for s in profile["sectors"]}
    u_cities = {k: v for k, v in (("hometown", profile.get("hometown")), ("current city", profile.get("current_city"))) if v}

    results = []
    for f in founders:
        c = f["company"]
        comp, reasons = {}, []
        edu = [x for x in f["facts"] if x["kind"] == "education"]
        exact = next((x for x in edu if x["value"] in u_edu), None)
        if exact:
            comp["college"] = 1.0
            reasons.append(("college", f"You both studied at {exact['value']}", exact))
        else:
            fam = next((x for x in edu if x.get("group") in u_fam), None)
            if fam:
                comp["college"] = 0.4
                reasons.append(("college", f"Fellow {fam['group']} alum ({fam['value']}; you: {u_fam[fam['group']]})", fam))

        jobs = [x for x in f["facts"] if x["kind"] == "company"]
        shared_job = next((x for x in jobs if x["value"] in u_cos), None)
        if shared_job:
            comp["company"] = 1.0
            reasons.append(("company", f"You both worked at {shared_job['value']}", shared_job))
        elif c["name"] in u_cos:
            comp["company"] = 1.0
            reasons.append(("company", f"You have worked at {c['name']}", u_cos[c["name"]]))

        home = next((x for x in f["facts"] if x["kind"] == "hometown"), None)
        if home and profile.get("hometown") and _norm(home["value"]) == _norm(profile["hometown"]):
            comp["hometown"] = 1.0
            reasons.append(("hometown", f"You're both from {home['value']}", home))
        shared_int = _interest_match(profile.get("interests") or [], [x for x in f["facts"] if x["kind"] == "interest"])
        if shared_int:
            comp["interest"] = 1.0
            reasons.append(("interest", f"You're both into {shared_int['value']}", shared_int))

        fit, row = fit_by_company[c["id"]]
        comp["fit"] = float(fit)
        if fit >= 0.35:
            terms = _shared_terms(vec, X[row], X[-1])
            if terms:
                reasons.append(("fit", f"Your work on {', '.join(terms)} lines up with what {c['name']} builds", None))

        shared_sectors = sorted(u_sectors & sectors_by_company[c["id"]])
        if shared_sectors:
            comp["sector"] = 1.0
            reasons.append(("sector", f"{c['name']} is in {', '.join(shared_sectors)}, a sector you picked", None))

        for label, city in u_cities.items():
            if city and city == c.get("city"):
                comp["city"] = 1.0
                reasons.append(("city", f"{c['name']} is based in {city}, your {label}", None))
                break

        if c.get("is_hiring"):
            comp["hiring"] = 1.0
            reasons.append(("hiring", f"{c['name']} is hiring now", None))
        comp["role"] = _role_score(f.get("role", ""), profile.get("roles", []))

        score = sum(W[k] * v for k, v in comp.items())
        ts, pref = c.get("team_size") or 0, profile.get("team_size_pref", "any")
        if (pref == "early" and ts > 50) or (pref == "growth" and not 50 <= ts <= 500):
            score *= 0.85
        score *= 0.85 + 0.15 * f.get("confidence", 0.5)      # trust in the founder record itself

        personal = sorted([r for r in reasons if r[0] in {"college", "company", "hometown", "interest", "city", "sector", "fit"}],
                          key=lambda r: -W[r[0]] * comp.get(r[0], 0))
        results.append({
            "founder_id": f["id"], "name": f["name"], "role": f["role"], "company": c["name"],
            "company_id": c["id"], "city": c.get("city"), "one_liner": c.get("one_liner"),
            "score": round(100 * score, 1),
            "connection": personal[0][1] if personal else "Relevant to your interests",
            "reasons": [{"type": t, "text": txt, "evidence": (ev or {}).get("evidence"), "source": (ev or {}).get("source")}
                        for t, txt, ev in reasons],
            "components": {k: round(v, 2) for k, v in comp.items()},
            "email": f.get("email"), "linkedin": f.get("linkedin"),
        })
    results.sort(key=lambda r: -r["score"])
    return results[:top] if top else results
