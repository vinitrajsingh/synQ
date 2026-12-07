"""Step 3d: email addresses a company publishes on its own domain, used to learn its email format.

Where we look (all public, all fetched politely, robots.txt obeyed):
  - pages already read in step 3a (homepage, about, team), served from the cache
  - the company's contact / privacy / terms / careers / press pages
    (Indian privacy policies often name a grievance officer with a personal address)
  - /.well-known/security.txt (RFC 9116), often a founder's or CTO's own address
  - public DNS: DMARC and TLS-RPT report addresses (rua/ruf), and the SOA "responsible person" mailbox.
    At a small startup whoever set up email is usually a founder or the CTO, and a report address
    must receive mail, so it is a real, working inbox. DNS is public by design: no terms to break.
  - optional: a web search API for "@domain"; we take only the result URLs and fetch each page
    ourselves, so the address comes from the page itself, not from a search snippet

Never: GitHub commit emails (GitHub's policy forbids it), LinkedIn, data-broker sites,
or probing webmail signup/reset forms.

Each address is labelled "generic" (hello@, support@) or "person". A person address is "named" when a
name written next to it on the page turns into exactly that address under one of the known formats.
"""
from __future__ import annotations

import logging
import re
import urllib.parse

from bs4 import BeautifulSoup

from . import config, http
from .emails import is_generic, pattern_for

log = logging.getLogger("synq.contacts")

CONTACT_HINT = re.compile(r"contact|privacy|terms|legal|careers|jobs|press|media|grievance|imprint|support", re.I)
CONTACT_GUESSES = ["/contact", "/contact-us", "/privacy", "/privacy-policy", "/terms", "/careers"]
SECURITY_TXT = "/.well-known/security.txt"
EMAIL = re.compile(r"[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}")
OBFUSCATED = re.compile(r"\b([A-Za-z0-9._\-]+)\s*[\[\(\{]\s*at\s*[\]\)\}]\s*([A-Za-z0-9\-]+)\s*[\[\(\{]\s*dot\s*"
                        r"[\]\)\}]\s*([A-Za-z.]{2,10})\b", re.I)
JUNK_PREFIX = re.compile(r"^(?:u00[0-9a-f]{2}|x[0-9a-f]{2}|%[0-9a-f]{2}|mailto:|2f|3a)+", re.I)   # escaped-HTML residue
NAME = re.compile(r"\b([A-Z][a-z]{1,20}(?:\s+[A-Z]\.)?(?:\s+[A-Z][a-z]{1,20}){1,2})\b")
# Sites that sell personal data, or whose terms forbid this use: never fetched even if a search returns them.
SKIP_HOSTS = ("linkedin.", "github.", "facebook.", "instagram.", "twitter.", "x.com", "youtube.", "crunchbase.",
              "zoominfo.", "rocketreach.", "apollo.io", "signalhire.", "contactout.", "lusha.", "hunter.io",
              "snov.io", "leadiq.", "clearbit.", "tracxn.", "glassdoor.", "ambitionbox.", "reddit.", "quora.")


CFEMAIL = re.compile(r"""data-cfemail=["']([0-9a-fA-F]{6,})["']|/cdn-cgi/l/email-protection#([0-9a-fA-F]{6,})""")


def cf_decode(hexstr: str) -> str:
    """Cloudflare hides published addresses from bots as hex XOR-ed with the first byte; browsers decode it."""
    try:
        key = int(hexstr[:2], 16)
        return "".join(chr(int(hexstr[i:i + 2], 16) ^ key) for i in range(2, len(hexstr), 2))
    except ValueError:
        return ""


def cloudflare_emails(html: str) -> list[tuple[str, int]]:
    """(address, position in html) for every Cloudflare-protected address on the page."""
    return [(cf_decode(m.group(1) or m.group(2)), m.start()) for m in CFEMAIL.finditer(html or "")]


def _clean(addr: str) -> str:
    local, _, dom = addr.lower().strip(" .").partition("@")
    return JUNK_PREFIX.sub("", local).strip("._-") + "@" + dom


def _on_domain(addr: str, domain: str) -> bool:
    dom = addr.split("@")[1]
    return bool(domain) and dom == domain        # subdomains are usually app tenants or systems, not people


def _entry(addr, context, source, via, company_name):
    local = addr.split("@")[0]
    e = {"email": addr, "kind": "generic" if is_generic(local, company_name) else "person",
         "name": None, "pattern": None, "source": source, "via": via}
    if e["kind"] == "person":
        for m in NAME.finditer(context or ""):
            pat = pattern_for(local, m.group(1))
            if pat and pat != "{last}":
                e["name"], e["pattern"] = m.group(1), pat
                break
    return e


def extract(text_or_html: str, url: str, domain: str, company_name: str, via: str, is_html=True) -> list[dict]:
    """Addresses on `domain` in one page, each with the line around it as context."""
    found: dict[str, dict] = {}

    def add(raw, context):
        addr = _clean(raw)
        if "@" not in addr or not _on_domain(addr, domain) or len(addr.split("@")[0]) < 2:
            return
        e = _entry(addr, context, url, via, company_name)
        if addr not in found or (e["name"] and not found[addr]["name"]):
            found[addr] = e

    if is_html:
        soup = BeautifulSoup(text_or_html, "html.parser")
        for a in soup.find_all("a", href=True):
            if a["href"].lower().startswith("mailto:"):
                parent = a.find_parent(["p", "li", "div", "td"]) or a
                add(urllib.parse.unquote(a["href"][7:].split("?")[0]),
                    a.get_text(" ", strip=True) + " " + parent.get_text(" ", strip=True)[:300])
        # addresses inside JSON blobs of JS-built sites; form placeholders ("rahul@acme.in") are examples, not people
        raw = re.sub(r"""placeholder\s*=\s*("[^"]*"|'[^']*')""", "", text_or_html, flags=re.I)
        for tag in soup(["script", "style", "noscript", "svg", "template"]):
            tag.decompose()
        lines = [re.sub(r"\s+", " ", ln).strip() for ln in soup.get_text("\n").split("\n")]
    else:
        raw, lines = text_or_html, text_or_html.splitlines()
    lines = [ln for ln in lines if ln]
    for i, line in enumerate(lines):
        context = " ".join(lines[max(0, i - 2):i + 1])
        for m in EMAIL.finditer(line):
            add(m.group(0), context)
        for m in OBFUSCATED.finditer(line):
            add(f"{m.group(1)}@{m.group(2)}.{m.group(3)}", context)
    if is_html:
        for addr, pos in cloudflare_emails(text_or_html):
            before = BeautifulSoup(text_or_html[max(0, pos - 400):pos], "html.parser").get_text(" ")
            add(addr, before[-200:])
    for m in EMAIL.finditer(raw):
        before = re.sub(r'<[^>]+>|\\[nrt"]|[\\"{}:,]', " ", raw[max(0, m.start() - 200):m.start()])
        add(m.group(0), before)          # e.g. "authorName":"Shradha Vadhone","authorEmail":"shradha.vadhone@..."
    return list(found.values())


def _txt(name: str) -> list[str]:
    try:
        import dns.resolver
        return [b"".join(r.strings).decode("utf-8", "ignore") for r in dns.resolver.resolve(name, "TXT", lifetime=8)]
    except Exception:
        return []


def dns_addresses(domain: str, company_name: str) -> list[dict]:
    """Report addresses in DMARC / TLS-RPT records and the SOA RNAME (e.g. madhav.vahan.ai -> madhav@vahan.ai)."""
    out: dict[str, dict] = {}
    for name, via in ((f"_dmarc.{domain}", "dns-dmarc"), (f"_smtp._tls.{domain}", "dns-tlsrpt")):
        for record in _txt(name):
            for addr in re.findall(r"mailto:([^,;\s!]+)", record, re.I):
                addr = _clean(addr)
                if "@" in addr and _on_domain(addr, domain) and addr not in out:
                    e = _entry(addr, "", f"dns:{name}", via, company_name)
                    e["deliverable"] = True          # report addresses must accept mail
                    out[addr] = e
    try:
        import dns.resolver
        rname = str(dns.resolver.resolve(domain, "SOA", lifetime=8)[0].rname).rstrip(".")
        local, _, host = rname.partition(".")
        if host == domain and "\\" not in local:
            addr = f"{local.lower()}@{domain}"
            if addr not in out:
                out[addr] = {**_entry(addr, "", f"dns:SOA {domain}", "dns-soa", company_name), "deliverable": None}
    except Exception:
        pass
    return list(out.values())


def _contact_links(home_html: str, base: str) -> list[str]:
    soup = BeautifulSoup(home_html, "html.parser")
    host = urllib.parse.urlsplit(base).netloc
    out = []
    for a in soup.find_all("a", href=True):
        href = urllib.parse.urljoin(base, a["href"].split("#")[0])
        if urllib.parse.urlsplit(href).netloc != host:
            continue
        if CONTACT_HINT.search(urllib.parse.urlsplit(href).path) or CONTACT_HINT.search(a.get_text(" ", strip=True)[:30]):
            if href not in out:
                out.append(href)
    return out


def _search_pages(domain: str) -> list[str]:
    """Optional: public pages elsewhere that mention '@domain' (press releases, event pages, job posts)."""
    if not config.BRAVE_API_KEY:
        return []
    data = http.get("https://api.search.brave.com/res/v1/web/search", robots=False, as_json=True, delay=1.1,
                    params={"q": f'"@{domain}"', "count": 10},
                    headers={"X-Subscription-Token": config.BRAVE_API_KEY, "Accept": "application/json"})
    urls = [r.get("url", "") for r in ((data or {}).get("web") or {}).get("results", [])]
    return [u for u in urls if u.startswith("http") and not any(s in u for s in SKIP_HOSTS)][:config.SEARCH_MAX_PAGES]


def collect(company: dict, site_pages: list[str] = ()) -> dict:
    base = company["website"] if "://" in company["website"] else "https://" + company["website"]
    domain = company.get("domain") or ""
    found: dict[str, dict] = {}
    pages_read = []

    def take(entries):
        for e in entries:
            if e["email"] not in found or (e["name"] and not found[e["email"]]["name"]):
                found[e["email"]] = e

    for url in site_pages:                     # already fetched in step 3a: cache hit, no request
        html = http.get(url)
        if html:
            take(extract(html, url, domain, company["name"], "site"))
    home = http.get(base)
    links = _contact_links(home, base) if home else []
    for url in (links + [urllib.parse.urljoin(base, g) for g in CONTACT_GUESSES])[:config.CONTACT_PAGES_MAX * 2]:
        if len(pages_read) >= config.CONTACT_PAGES_MAX:
            break
        if url in site_pages or url in pages_read:
            continue
        html = http.get(url)
        if html:
            pages_read.append(url)
            take(extract(html, url, domain, company["name"], "site"))
    sec_url = urllib.parse.urljoin(base, SECURITY_TXT)
    sec = http.get(sec_url, html_only=False)
    if sec and not sec.lstrip().startswith("<") and "contact:" in sec.lower():
        pages_read.append(sec_url)
        take(extract(sec, sec_url, domain, company["name"], "security.txt", is_html=False))
    take(dns_addresses(domain, company["name"]))
    for url in _search_pages(domain):
        html = http.get(url)
        if html:
            pages_read.append(url)
            take(extract(html, url, domain, company["name"], "search"))
    return {"company_id": company["id"], "domain": domain, "pages": pages_read, "entries": list(found.values())}
