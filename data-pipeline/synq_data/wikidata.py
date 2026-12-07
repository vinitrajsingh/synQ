"""Step 3b: Wikidata (CC0 licence). Founders/CEO of the company, with their colleges and employers.

Uses only the fast entity API (wbsearchentities + wbgetentities), not the SPARQL endpoint,
which is slow and times out under load. Three or four small requests per company.
"""
from __future__ import annotations

import logging

from . import config, http
from .companies import root_domain

log = logging.getLogger("synq.wikidata")


def _api(**params):
    return http.get(config.WIKIDATA_API, robots=False, as_json=True, delay=config.WIKIDATA_DELAY,
                    params={**params, "format": "json"}) or {}


def _claim_ids(ent: dict, prop: str) -> list[str]:
    out = []
    for c in (ent.get("claims") or {}).get(prop, []):
        v = c.get("mainsnak", {}).get("datavalue", {}).get("value")
        if isinstance(v, dict) and v.get("id"):
            out.append(v["id"])
    return out


def _claim_str(ent: dict, prop: str) -> list[str]:
    return [c["mainsnak"]["datavalue"]["value"] for c in (ent.get("claims") or {}).get(prop, [])
            if isinstance(c.get("mainsnak", {}).get("datavalue", {}).get("value"), str)]


def _entities(ids, props="claims|labels"):
    ents = {}
    ids = list(dict.fromkeys(ids))
    for i in range(0, len(ids), 50):
        ents.update(_api(action="wbgetentities", ids="|".join(ids[i:i + 50]), props=props,
                         languages="en").get("entities", {}))
    return ents


def _label(ent: dict) -> str | None:
    return (ent.get("labels") or {}).get("en", {}).get("value")


def lookup(company: dict) -> dict:
    res = {"company_id": company["id"], "qid": None, "founders": []}
    ids = [x["id"] for x in _api(action="wbsearchentities", search=company["name"], language="en",
                                 type="item", limit="5").get("search", [])]
    if not ids:
        return res
    cands = _entities(ids, props="claims")
    # Accept an entity only if its official website (P856) matches the company's domain.
    qid = next((eid for eid, ent in cands.items()
                if any(root_domain(s) == company.get("domain") for s in _claim_str(ent, "P856"))), None)
    if not qid:
        return res
    res["qid"] = qid
    co = cands[qid]
    roles = {pid: "Founder" for pid in _claim_ids(co, "P112")}
    for pid in _claim_ids(co, "P169"):
        roles.setdefault(pid, "CEO")
    if not roles:
        return res
    people = _entities(list(roles))
    people = {pid: e for pid, e in people.items() if "Q5" in _claim_ids(e, "P31")}   # humans only
    ref_ids = [r for e in people.values() for prop in ("P69", "P108") for r in _claim_ids(e, prop)]
    labels = {eid: _label(e) for eid, e in _entities(ref_ids, props="labels").items()} if ref_ids else {}
    for pid, e in people.items():
        li = _claim_str(e, "P6634")
        res["founders"].append({
            "name": _label(e) or pid, "role": roles[pid],
            "education": sorted({labels.get(x) for x in _claim_ids(e, "P69")} - {None}),
            "employers": sorted({labels.get(x) for x in _claim_ids(e, "P108")} - {None}),
            "linkedin": f"https://www.linkedin.com/in/{li[0]}" if li else None,
            "source": f"https://www.wikidata.org/wiki/{pid}", "source_type": "wikidata",
        })
    return res
