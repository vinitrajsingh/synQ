"""Step 3a: read the startup's own website (homepage + about/team pages), robots.txt permitting.

Finds founder names and roles, the bio text near each name, LinkedIn links shown on the
page, and any email addresses the company publishes on its own domain.
"""
from __future__ import annotations

import logging
import re
import urllib.parse

from bs4 import BeautifulSoup

from . import config, http, render

log = logging.getLogger("synq.website")

PAGE_HINT = re.compile(r"about|team|founder|story|people|leadership|who-we-are|company", re.I)
GUESSES = ["/about", "/about-us", "/team", "/company", "/our-team"]
ROLE = re.compile(r"\b(co-?\s?founder|founder|ceo|cto|coo|cpo|chief [a-z]+ officer)\b", re.I)
FOUNDER_ROLE = re.compile(r"\b(co-?\s?founder|founder|ceo|cto)\b", re.I)
NAME = r"(?:Dr\.?\s+)?[A-Z][a-zA-Z'’\-]{1,20}(?:\s+[A-Z]\.)?(?:\s+[A-Z][a-zA-Z'’\-]{1,20}){1,2}"
NAME_LINE = re.compile(rf"^({NAME})$")
NAME_THEN_ROLE = re.compile(rf"^({NAME})\s*[,\-–—|:(]\s*(.{{0,60}})$")
FOUNDED_BY = re.compile(rf"(?:founded|started|co-founded)\s+(?:in\s+\d{{4}}\s+)?by\s+((?:{NAME})(?:\s*(?:,|and|&)\s*(?:{NAME}))*)")
EMAIL = re.compile(r"[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}")
NOT_NAME = {"Our", "The", "Meet", "About", "Team", "Founder", "Founders", "Co", "Chief", "Officer", "Head", "Contact",
            "Read", "More", "Join", "Us", "Company", "Private", "Limited", "Pvt", "Ltd", "India", "Inc", "Leadership",
            "Board", "Advisors", "Investors", "Backed", "Combinator", "Get", "Book", "Demo", "Learn", "Careers",
            "Product", "Engineering", "Executive", "Officer", "Technology", "Operating", "Built", "Made", "With",
            "Privacy", "Policy", "Terms", "Service", "Services", "Solutions", "Platform", "Customers", "Partners",
            "Blog", "News", "Home", "Sign", "Log", "Login", "Request", "Access", "Start", "Free", "Trial", "All",
            "Rights", "Reserved", "Copyright", "Founding", "Story", "Vision", "Mission", "Values", "Why", "How"}


NOT_NAME |= {"Interview", "Process", "Yellow", "Regionalist", "Codeforces", "Expert", "Master", "Grandmaster",
             "Candidate", "Specialist", "Alumni", "Alumnus", "Award", "Winner", "Gold", "Medal", "Medalist", "Office",
             "Hiring", "Manager", "Round", "Call", "Culture", "Benefits", "Open", "Roles", "Apply", "Now", "Team",
             "Customer", "Success", "Case", "Study", "Studies", "Trusted", "Featured", "Forbes", "Under",
             "Personal", "Intro", "Introduction", "Welcome", "Hello", "Hey", "Note", "Letter", "Message",
             "Establishment", "Year", "Founded", "Since", "Headquarters", "Location", "Employees"}


def _valid_name(name: str, company: str) -> bool:
    from .gazetteer import COLLEGES, COMPANIES

    toks = re.sub(r"^Dr\.?\s+", "", name).split()
    if not 2 <= len(toks) <= 4:
        return False
    if any(t.isupper() and len(t.strip(".")) > 2 for t in toks):     # "ACM-ICPC", "IIT"
        return False
    if COLLEGES.find(name) or COMPANIES.find(name):                   # "IIT Delhi", "Goldman Sachs"
        return False
    comp = set(company.lower().split())
    return not any(t.strip(".") in NOT_NAME or t.lower() in comp for t in toks)


def _visible_lines(soup: BeautifulSoup):
    for tag in soup(["script", "style", "noscript", "svg", "template"]):
        tag.decompose()
    lines = []
    for raw in soup.get_text("\n").split("\n"):
        line = re.sub(r"\s+", " ", raw).strip()
        if line and len(line) <= 400:
            lines.append(line)
    return lines


ROLE_START = re.compile(r"^[,\-–—|:]?\s*(?:the\s+)?(?:co-?\s?founder|founder|ceo|cto)\b", re.I)
ROLE_WORDS = re.compile(r"\b(co-?\s?founders?|founders?|ceo|cto|coo|cpo|cbo|cfo|chief|officer|executive|technology|"
                        r"operating|technical|business|product|managing|director|partner|president|and|the|of)\b|[&/]", re.I)


def _role_is_ours(role: str, company: str) -> bool:
    """'Founder - Heroku' or 'CEO at Acme' in a testimonial names another org: reject."""
    if re.search(r"'s\b|’s\b|\boffice\b|\bformer\b|\bex-|\bwith a\b", role, re.I):   # "CEO's Office", advisors
        return False
    parts = re.split(r"\s+(?:-|–|—|at|@|\||of)\s+|,\s*|\(", role)
    for part in parts[1:]:
        leftover = ROLE_WORDS.sub(" ", part).strip(" .)")
        if leftover and company.lower() not in part.lower():
            return False
    # the role itself should be mostly role words: "30 min with a founder or hiring manager" is not a role
    rest = re.sub(re.escape(company), " ", ROLE_WORDS.sub(" ", role), flags=re.I)
    words = re.findall(r"[A-Za-z]{2,}", rest)
    # "CEO Techno Sportswear": capitalised words after the title name another organisation
    if len([w for w in words if w[0].isupper() and w.lower() not in {"scientist", "scientific", "director"}]) >= 2:
        return False
    return len(words) <= 2


def _first_clause(text: str) -> str:
    return re.split(r"(?<=[A-Za-z)])\.\s|;", text.strip(" ,-–—|:"), maxsplit=1)[0][:60]


def _founders_from_lines(lines, company, url):
    found = {}

    def add(name, role, bio_lines):
        name = name.strip()
        if not _valid_name(name, company) or (role and not _role_is_ours(role, company)):
            return
        # testimonial card: "Max Levchin / Co-Founder & CEO / Affirm" (title, then another company's name)
        nxt = (bio_lines[0] if bio_lines else "").strip()
        if role and nxt.lower().startswith(role.strip().lower()):
            tail = nxt[len(role.strip()):].strip(" ,-–|")
            if tail and len(tail.split()) <= 3 and tail[0].isupper() and company.lower() not in tail.lower():
                return
        rec = found.setdefault(name, {"name": name, "role": "", "bio": "", "source": url, "source_type": "website"})
        if role and not rec["role"]:
            rec["role"] = role.strip()[:60]
        bio = " ".join(bio_lines).strip()
        if len(bio) > len(rec["bio"]):
            rec["bio"] = bio[:800]

    def bio_after(i):
        bio = []
        for nxt in lines[i + 1:i + 4]:            # stop at the next person card
            if NAME_LINE.match(nxt) or (FOUNDER_ROLE.search(nxt) and len(nxt) <= 60):
                break
            bio.append(nxt)
        return bio

    for i, line in enumerate(lines):
        m = NAME_THEN_ROLE.match(line)
        if m and FOUNDER_ROLE.search(m.group(2)):
            add(m.group(1), _first_clause(m.group(2)), bio_after(i))
            continue
        prev = lines[i - 1] if i else ""
        if ROLE_START.match(line) and NAME_LINE.match(prev):
            # "Jane Doe" / ", co-founder and CEO. Previously at X. IIT Bombay."
            add(prev, _first_clause(line), [line] + bio_after(i))
            continue
        if FOUNDER_ROLE.search(line) and len(line) <= 60:
            for j in (i - 1, i - 2):
                if j >= 0 and NAME_LINE.match(lines[j]):
                    add(lines[j], line, bio_after(i))
                    break
        fm = re.search(r"(?:founded|started|co-founded)\s+(?:in\s+\d{4}\s+)?by\s+(.+)", line)
        if fm:
            # "founded by A (CEO), who ...; B (CTO), who ...; and C (COO)" -> one bio segment per person
            for seg in re.split(r";|\.\s", fm.group(1)):
                for nm in re.finditer(rf"(?:^|,|\band\b|&)\s*({NAME})\s*(?:\(([^)]{{1,30}})\))?", seg.strip()):
                    if NAME_LINE.match(nm.group(1)):
                        add(nm.group(1), nm.group(2) or "Founder", [seg.strip()])
    return list(found.values())


def _founders_from_jsonld(soup, company, url):
    """schema.org Organization.founder, when a site embeds it."""
    import json as _json

    out = []

    def walk(node):
        if isinstance(node, dict):
            for key in ("founder", "founders"):
                val = node.get(key)
                for p in (val if isinstance(val, list) else [val] if val else []):
                    if isinstance(p, dict) and p.get("name"):
                        same = p.get("sameAs") or []
                        same = same if isinstance(same, list) else [same]
                        alumni = p.get("alumniOf") or []
                        alumni = alumni if isinstance(alumni, list) else [alumni]
                        bio = " ".join(filter(None, [p.get("description", ""), "Studied at " + ", ".join(
                            a.get("name", "") if isinstance(a, dict) else str(a) for a in alumni) + "." if alumni else ""]))
                        out.append({"name": p["name"].strip(), "role": p.get("jobTitle") or "Founder", "bio": bio,
                                    "linkedin": next((s for s in same if "linkedin.com/in/" in str(s)), None),
                                    "source": url, "source_type": "website"})
            for v in node.values():
                walk(v)
        elif isinstance(node, list):
            for v in node:
                walk(v)

    for s in soup.find_all("script", type="application/ld+json"):
        try:
            walk(_json.loads(s.string or ""))
        except ValueError:
            continue
    return [f for f in out if _valid_name(f["name"], company)]


def _discover_links(soup, base):
    links = []
    host = urllib.parse.urlsplit(base).netloc
    for a in soup.find_all("a", href=True):
        href = urllib.parse.urljoin(base, a["href"].split("#")[0])
        if urllib.parse.urlsplit(href).netloc != host:
            continue
        if PAGE_HINT.search(urllib.parse.urlsplit(href).path) or PAGE_HINT.search(a.get_text(" ", strip=True)[:40]):
            if href.rstrip("/") != base.rstrip("/") and href not in links:
                links.append(href)
    return links


SITEMAP_HINT = re.compile(r"about|team|founder|story|people|leadership|author|press|media|announc|funding|raise|"
                          r"launch|seed-round|series-a|who-we-are|our-journey", re.I)


def _text_len(html: str | None) -> int:
    if not html:
        return 0
    soup = BeautifulSoup(html, "html.parser")
    for tag in soup(["script", "style", "noscript", "svg", "template"]):
        tag.decompose()
    return len(soup.get_text(" ", strip=True))


def _sitemap_urls(base: str, limit: int = 4) -> list[str]:
    """Pages listed in the site's own sitemap that look like team / founder / press pages."""
    root = f"{urllib.parse.urlsplit(base).scheme}://{urllib.parse.urlsplit(base).netloc}"
    http.robots_allows(base)                                   # loads robots.txt (and its Sitemap: lines)
    rp = http._robots.get(root)
    maps = list((rp.site_maps() if rp else None) or []) or [root + "/sitemap.xml"]
    urls, seen_maps = [], 0
    while maps and seen_maps < 4:
        xml = http.get(maps.pop(0), html_only=False)
        seen_maps += 1
        if not xml:
            continue
        locs = re.findall(r"<loc>\s*([^<\s]+)\s*</loc>", xml)
        if "<sitemapindex" in xml:                             # index: follow the child maps that look useful
            maps += sorted(locs, key=lambda u: not re.search(r"page|post|team|author|press|blog", u))[:3]
            continue
        urls += [u for u in locs if SITEMAP_HINT.search(urllib.parse.urlsplit(u).path)]
    host = urllib.parse.urlsplit(base).netloc.replace("www.", "")
    urls = [u for u in dict.fromkeys(urls) if urllib.parse.urlsplit(u).netloc.replace("www.", "") == host]
    return sorted(urls, key=lambda u: (not re.search(r"about|team|founder|leadership|people", u), len(u)))[:limit]


def crawl(company: dict) -> dict:
    base = company["website"]
    if "://" not in base:
        base = "https://" + base
    domain = company.get("domain") or ""
    pages: dict[str, str] = {}
    home = http.get(base)
    js_site = _text_len(home) < 600                            # empty shell: needs a browser to show content
    if js_site:
        home = render.render(base) or home

    def fetch(u):
        h = http.get(u)
        if js_site and _text_len(h) < 600:
            h = render.render(u) or h
        return h

    links = []
    if home:
        pages[base] = home
        links = _discover_links(BeautifulSoup(home, "html.parser"), base)
    candidates = links[:4] if len(links) >= 2 else links + [urllib.parse.urljoin(base, g) for g in GUESSES]
    for u in candidates:
        if len(pages) >= config.MAX_PAGES_PER_SITE:
            break
        if u not in pages:
            h = fetch(u)
            if h:
                pages[u] = h

    result = _read_pages(company, pages, domain)
    if not result["founders"]:                                 # second chance: the site's own sitemap
        extra = {}
        for u in _sitemap_urls(base):
            if u not in pages:
                h = fetch(u)
                if h:
                    extra[u] = h
        if extra:
            pages.update(extra)
            result = _read_pages(company, pages, domain)
    result["rendered"] = js_site
    return result


def _read_pages(company, pages, domain):
    founders, emails, linkedin = {}, set(), {}
    for url, html in pages.items():
        if "lorem ipsum" in html.lower():          # unfinished template page: placeholder people
            continue
        soup = BeautifulSoup(html, "html.parser")
        for f in _founders_from_jsonld(soup, company["name"], url):
            founders.setdefault(f["name"], f)
        for a in soup.find_all("a", href=True):
            href = a["href"]
            if href.startswith("mailto:"):
                emails.add(href[7:].split("?")[0].strip().lower())
            elif "linkedin.com/in/" in href:
                label = a.get_text(" ", strip=True) or a.get("aria-label", "") or a.get("title", "")
                linkedin[href.split("?")[0]] = label
        from .contacts import cloudflare_emails
        for addr, _ in cloudflare_emails(html):
            emails.add(addr.lower())
        lines = _visible_lines(soup)
        for line in lines:
            for e in EMAIL.findall(line):
                emails.add(e.lower())
        for f in _founders_from_lines(lines, company["name"], url):
            prev = founders.get(f["name"])
            if not prev or len(f["bio"]) > len(prev["bio"]):
                founders[f["name"]] = f

    # Several people with the same bare C-level title and no "founder" in it is a testimonial wall, not a team page.
    titles = {}
    for f in founders.values():
        t = f["role"].strip().lower()
        if t and "founder" not in t:
            titles.setdefault(t, []).append(f["name"])
    for t, names in titles.items():
        if len(names) >= 2:
            for n in names:
                founders.pop(n, None)

    own_emails = sorted(e for e in emails if domain and e.endswith("@" + domain) or (domain and e.endswith("." + domain))
                        if not re.search(r"\.(png|jpe?g|gif|svg|webp)$", e))
    # attach LinkedIn URLs whose slug or label matches a founder's name
    for f in founders.values():
        first, last = f["name"].lower().split()[0], f["name"].lower().split()[-1]
        for href, label in linkedin.items():
            slug = href.lower().rstrip("/").split("/")[-1]
            if (first in slug and last in slug) or (label and f["name"].lower() in label.lower()):
                f["linkedin"] = href
                break
    return {"company_id": company["id"], "pages": list(pages), "founders": list(founders.values()),
            "emails": own_emails, "linkedin_links": list(linkedin)}
