"""Step 3c: press coverage via GDELT (free, open news index) and, optionally, a web search API
(BRAVE_API_KEY), plus article text where robots.txt allows.

Keeps only sentences that mention the company together with a founder cue or a known
founder name, and proposes founder names from patterns like "co-founder and CEO Jane Doe".
"""
from __future__ import annotations

import logging
import re
import urllib.parse
from datetime import datetime, timezone

from bs4 import BeautifulSoup

from . import config, http
from .extract import sentences

log = logging.getLogger("synq.press")

NAME = r"[A-Z][a-z]+(?:\s+[A-Z][a-z]+){1,2}"
ROLE = r"(?i:co-?founder(?:\s*(?:and|&)\s*(?:ceo|cto|coo))?|founder(?:\s*(?:and|&)\s*(?:ceo|cto))?|ceo|cto)"
ROLE_THEN_NAME = re.compile(rf"\b{ROLE},?\s+({NAME})")
NAME_THEN_ROLE = re.compile(rf"({NAME}),\s+(?:the\s+)?{ROLE}\b")
FOUNDER_CUE = re.compile(r"\b(co-?founder|founder|founded|ceo|cto|alumn|graduate|previously|former|ex-)", re.I)
BAD_FIRST = {"The", "This", "Its", "Their", "Our", "And", "But", "Former", "Group", "Chief", "Executive", "Startup",
             "Company", "India", "Indian", "Mr", "Ms", "Dr", "Co", "Founder", "Fintech", "Edtech", "Healthtech"}


def _names_in(text: str):
    out = []
    for rx in (ROLE_THEN_NAME, NAME_THEN_ROLE):
        for m in rx.finditer(text):
            n = m.group(1).strip()
            if n.split()[0] not in BAD_FIRST:
                out.append(n)
    return out


def _article_sentences(url: str, company: str):
    html = http.get(url)                      # robots.txt enforced inside http.get
    if not html:
        return []
    soup = BeautifulSoup(html, "html.parser")
    text = "\n".join(p.get_text(" ", strip=True) for p in soup.find_all("p"))
    return [s for s in sentences(text) if company in s or FOUNDER_CUE.search(s)][:40]


def _search_articles(company: dict) -> list[dict]:
    """Optional: news/profile pages from a search API. Only links are used; we read each page ourselves."""
    if not config.BRAVE_API_KEY:
        return []
    from .contacts import SKIP_HOSTS
    data = http.get("https://api.search.brave.com/res/v1/web/search", robots=False, as_json=True, delay=1.1,
                    params={"q": f'"{company["name"]}" founder OR co-founder OR CEO', "count": 10},
                    headers={"X-Subscription-Token": config.BRAVE_API_KEY, "Accept": "application/json"})
    out = []
    for r in ((data or {}).get("web") or {}).get("results", []):
        url = r.get("url", "")
        if not url.startswith("http") or any(s in url for s in SKIP_HOSTS) or (company.get("domain") or "~") in url:
            continue
        if company["name"].lower() in (r.get("title", "") + " " + r.get("description", "")).lower():
            out.append({"url": url, "title": r.get("title", ""), "domain": urllib.parse.urlsplit(url).netloc,
                        "seendate": ""})
    return out[:6]


def search(company: dict) -> dict:
    name = company["name"]
    res = {"company_id": company["id"], "articles": [], "candidates": []}
    if len(name) < 4:                         # GDELT rejects very short phrases; too ambiguous anyway
        return res
    today = datetime.now(timezone.utc).strftime("%Y%m%d") + "000000"
    params = {"query": f'"{name}" (founder OR cofounder OR CEO)', "mode": "artlist", "maxrecords": "25",
              "format": "json", "sort": "hybridrel", "startdatetime": config.GDELT_START, "enddatetime": today}
    data = None
    for attempt in range(3):   # GDELT answers a plain-text notice when rate-limited; back off and retry
        data = http.get(config.GDELT_URL, robots=False, as_json=True, delay=config.GDELT_DELAY * (attempt + 1),
                        params=params)
        if data is not None:
            break
    arts = [a for a in (data or {}).get("articles", []) if name.lower() in a.get("title", "").lower()]
    arts += _search_articles(company)
    res["gdelt_ok"] = data is not None
    fetched = 0
    for a in arts[:10]:
        item = {"url": a["url"], "title": a.get("title", ""), "domain": a.get("domain"),
                "date": a.get("seendate", "")[:8], "sentences": []}
        cands = _names_in(item["title"])
        if config.FETCH_ARTICLES and fetched < config.MAX_ARTICLES_PER_COMPANY:
            item["sentences"] = _article_sentences(a["url"], name)
            fetched += 1 if item["sentences"] else 0
            for s in item["sentences"]:
                if name in s:
                    cands += _names_in(s)
        res["articles"].append(item)
        for c in cands:
            if c.lower() not in name.lower():
                res["candidates"].append({"name": c, "source": a["url"], "source_type": "press"})
    return res
