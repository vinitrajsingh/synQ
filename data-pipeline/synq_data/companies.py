"""Step 1-2: seed the company pool, then select the startups worth targeting."""
from __future__ import annotations

import csv
import logging
import re
import urllib.parse

from . import config, http
from .gazetteer import normalize_city

log = logging.getLogger("synq.companies")


def slugify(s: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")


def root_domain(url: str | None) -> str | None:
    if not url:
        return None
    if "://" not in url:
        url = "https://" + url
    host = urllib.parse.urlsplit(url).netloc.lower().split(":")[0]
    host = host[4:] if host.startswith("www.") else host
    parts = host.split(".")
    if len(parts) >= 3 and parts[-2] in {"co", "com", "net", "org", "ac", "gov"} and len(parts[-1]) == 2:
        return ".".join(parts[-3:])          # e.g. foo.co.in
    return ".".join(parts[-2:]) if len(parts) >= 2 else host


def _batch_year(batch: str | None) -> int | None:
    m = re.search(r"(20\d\d)", batch or "")
    return int(m.group(1)) if m else None


def seed_yc_oss():
    """Indian, active companies from the community yc-oss dataset (facts only)."""
    data = http.get(config.YC_OSS_URL, robots=False, as_json=True) or []
    out = []
    for c in data:
        locs = c.get("all_locations") or ""
        if c.get("status") != "Active" or "India" not in locs or not c.get("website"):
            continue
        city_part = next((l for l in locs.split(";") if "India" in l), locs)
        out.append({
            "id": f"yc-{c['slug']}",
            "name": c["name"].strip(),
            "website": c["website"].strip(),
            "domain": root_domain(c["website"]),
            "one_liner": c.get("one_liner") or "",
            "description": c.get("long_description") or "",
            "industry": c.get("industry") or "",
            "subindustry": c.get("subindustry") or "",
            "tags": c.get("tags") or [],
            "batch": c.get("batch") or "",
            "batch_year": _batch_year(c.get("batch")),
            "team_size": c.get("team_size") or 0,
            "is_hiring": bool(c.get("isHiring")),
            "stage": c.get("stage") or "",
            "city": normalize_city(city_part),
            "location": locs,
            "source": "yc-oss",
            "source_url": c.get("url"),   # stored as a link for humans; never fetched
        })
    log.info("yc-oss: %d active Indian companies", len(out))
    return out


def seed_manual():
    """Your own picks (e.g. from funding news you read). Always kept by selection."""
    path = config.SEEDS / "manual_companies.csv"
    if not path.exists():
        return []
    out = []
    with path.open(encoding="utf-8") as f:
        for row in csv.DictReader(r for r in f if not r.startswith("#")):
            if not (row.get("name") and row.get("website")):
                continue
            out.append({
                "id": f"m-{slugify(row['name'])}", "name": row["name"].strip(), "website": row["website"].strip(),
                "domain": root_domain(row["website"]), "one_liner": row.get("one_liner", ""),
                "description": row.get("description", ""), "industry": row.get("industry", ""),
                "subindustry": "", "tags": [t.strip() for t in (row.get("tags") or "").split(";") if t.strip()],
                "batch": "", "batch_year": int(row["founded"]) if (row.get("founded") or "").isdigit() else None,
                "team_size": int(row["team_size"]) if (row.get("team_size") or "").isdigit() else 0,
                "is_hiring": (row.get("is_hiring") or "").lower() in {"y", "yes", "true", "1"},
                "stage": row.get("stage", ""), "city": normalize_city(row.get("city")), "location": row.get("city", ""),
                "source": "manual", "source_url": row.get("source_url", ""), "why": row.get("why", ""),
            })
    log.info("manual seeds: %d", len(out))
    return out


def score_company(c) -> tuple[float, list[str]]:
    """The 'startups I would want to work at' rule. Transparent and editable."""
    s, why = 0.0, []
    if c["source"] == "manual":
        s += 100; why.append("hand-picked")
    if c.get("is_hiring"):
        s += 3; why.append("hiring now")
    y = c.get("batch_year") or 0
    if y >= 2022:
        s += 2; why.append("young (2022+)")
    elif y >= 2018:
        s += 1; why.append("2018-2021")
    ts = c.get("team_size") or 0
    if 10 <= ts <= 300:
        s += 2; why.append("team 10-300")
    elif 3 <= ts <= 1000:
        s += 1
    w = config.INDUSTRY_WEIGHTS.get(c.get("industry"), 0)
    if w:
        s += w; why.append(f"sector {c['industry']}")
    return s, why


def select(companies, top: int | None = None):
    top = top or config.SELECT_TOP
    seen, uniq = set(), []
    for c in companies:                       # manual first, so it wins on duplicate domains
        if c["domain"] and c["domain"] in seen:
            continue
        seen.add(c["domain"])
        uniq.append(c)
    for c in uniq:
        c["select_score"], c["select_reasons"] = score_company(c)
    uniq.sort(key=lambda c: (-c["select_score"], c["name"]))
    return uniq[:top]
