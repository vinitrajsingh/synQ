"""Step 5: founder email finding and verification. Plain-language guide: docs/email-finding.md

Statuses and confidence (best first):
  manual     a human found it (curation file)                                          0.90
  published  the company itself publishes this founder's address (page, security.txt or DNS):
               full name or named on the page 0.95 | first name only 0.90
  verified   a mail server / verification service says it exists, domain not catch-all 0.90
  pattern    the company's format, learned from other addresses it publishes:
               2+ named addresses agree 0.80 | 1 named 0.75 | 2+ unnamed agree 0.60 | 1 unnamed 0.55
  guess      no evidence; most likely format for the company's size, domain has MX    0.45 small team (first@),
                                                                                     0.40 >50 people (first.last@)
  fallback   founders@ / ceo@ inbox the company publishes, offered when the personal
             address is weaker than it                                                 0.60
  no_mx      the domain receives no email                                              0
Employee addresses are used only to learn the format: the database keeps the pattern, how many
addresses supported it and the pages they came from, never the addresses themselves.
"""
from __future__ import annotations

import logging
import re
import unicodedata

from . import config, verify

log = logging.getLogger("synq.emails")

# Priors for Indian startup founders (founders very often own first@ on their domain).
PATTERNS = [("{first}", 0.45), ("{first}.{last}", 0.30), ("{first}{last}", 0.20), ("{f}{last}", 0.15),
            ("{first}{l}", 0.10), ("{first}_{last}", 0.06), ("{last}", 0.05), ("{f}.{last}", 0.05)]
PRIOR = dict(PATTERNS)
# Bigger companies run out of short names, so first.last@ becomes the norm past ~50 people.
LARGE_TEAM = 50
PATTERNS_LARGE = [("{first}.{last}", 0.40), ("{first}", 0.25), ("{f}{last}", 0.15), ("{first}{last}", 0.12),
                  ("{first}_{last}", 0.06), ("{f}.{last}", 0.05), ("{first}{l}", 0.05), ("{last}", 0.03)]
FOUNDERS_INBOX_CONF = 0.60     # a shared inbox (founders@) that the founders read

# Role / team mailboxes. Never treated as a person and never used to learn a pattern.
GENERIC = {
    "hello", "hi", "hey", "info", "contact", "contactus", "team", "founders", "founder", "cofounders", "support",
    "careers", "career", "hr", "jobs", "job", "hiring", "talent", "recruit", "recruiting", "recruitment", "people",
    "press", "media", "pr", "sales", "admin", "help", "helpdesk", "desk", "partnerships", "partners", "partner",
    "business", "bd", "legal", "privacy", "dpo", "grievance", "grievances", "compliance", "nodal", "escalation",
    "security", "abuse", "noreply", "no-reply", "donotreply", "postmaster", "webmaster", "mailer-daemon",
    "billing", "accounts", "account", "finance", "payments", "invoices", "ops", "operations", "marketing",
    "growth", "investors", "investor", "ir", "office", "care", "customercare", "customers", "customer",
    "feedback", "enquiry", "enquiries", "inquiry", "inquiries", "query", "queries", "connect", "humans",
    "community", "events", "editor", "newsletter", "ask", "service", "services", "orders", "order", "returns",
    "refunds", "product", "tech", "engineering", "dev", "developers", "api", "mail", "email", "notifications",
    "alerts", "admissions", "learn", "study", "students", "write", "reachout", "namaste", "general", "main",
    "domains", "dns", "it", "data", "research", "design", "content", "social", "brand", "studio", "labs",
    "infosec", "cybercell", "cyber", "documentation", "docs", "remove", "optout", "opt-out", "unsubscribe",
    "lockdesk", "usersupport", "nodalofficer", "fraud", "risk", "kyc", "disputes", "chargeback", "merchant",
    "dmarc", "reports", "report", "agg", "aggregate", "forensic", "mailauth", "hostmaster", "devops", "sysadmin",
    "tlsrpt", "spam", "bounce", "bounces", "root", "system", "server", "cloud", "aws", "gcp", "google", "awsdns",
}
_GENERIC_START = ("info", "support", "help", "contact", "noreply", "no-reply", "hello", "team")
_PATTERN_RE = {  # shape of a local part when we don't know whose address it is
    "{first}.{last}": (re.compile(r"^[a-z]{2,}\.[a-z]{2,}$"), 0.6),
    "{f}.{last}": (re.compile(r"^[a-z]\.[a-z]{2,}$"), 0.6),
    "{first}_{last}": (re.compile(r"^[a-z]{2,}_[a-z]{2,}$"), 0.6),
    "{first}": (re.compile(r"^[a-z]{3,12}$"), 0.4),          # could also be firstlast/flast: weak vote
    "{first}{last}": (re.compile(r"^[a-z]{13,24}$"), 0.3),
}


def _parts(name: str):
    n = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode().lower()
    toks = ["".join(ch for ch in t if ch.isalpha()) for t in n.replace("-", " ").split()]
    toks = [t for t in toks if t and t not in {"dr", "mr", "ms", "mrs"}]
    if not toks:
        return None
    first, last = toks[0], toks[-1] if len(toks) > 1 else ""
    return {"first": first, "last": last, "f": first[:1], "l": last[:1]}


def candidates(name: str, domain: str, first_pattern: str | None = None, team_size: int | None = None):
    """All likely addresses for a person, best first: the company's learned format (if any), then the
    most likely format for a company of this size (first@ for small teams, first.last@ past ~50 people)."""
    p = _parts(name)
    if not p:
        return []
    table = PATTERNS_LARGE if (team_size or 0) > LARGE_TEAM else PATTERNS
    prior = dict(table)
    order = [pat for pat, _ in table]
    if first_pattern in order:
        order.remove(first_pattern)
        order.insert(0, first_pattern)
    out, seen = [], set()
    for pat in order:
        if ("{last}" in pat or "{l}" in pat) and not p["last"]:
            continue
        addr = pat.format(**p) + "@" + domain
        if addr not in seen:
            seen.add(addr)
            out.append((pat, addr, prior[pat]))
    return out


def pattern_for(local: str, name: str) -> str | None:
    """Which format turns this person's name into this local part? 'riya.sharma' + 'Riya Sharma' -> {first}.{last}"""
    p = _parts(name)
    if not p:
        return None
    for pat, _ in PATTERNS:
        if ("{last}" in pat or "{l}" in pat) and not p["last"]:
            continue
        if pat.format(**p) == local:
            return pat
    return None


def is_generic(local: str, company_name: str = "") -> bool:
    toks = [t for t in re.split(r"[._+\-]", local.lower()) if t]
    if not toks or any(ch.isdigit() for ch in local):
        return True
    comp = {t for t in re.split(r"[^a-z]", company_name.lower()) if t}
    low = local.lower()
    if low in GENERIC or all(t in GENERIC or t in comp for t in toks):
        return True
    # compound team inboxes: usersupport@, loansupport@, infosec@, salesteam@
    return low.startswith(_GENERIC_START) or any(low.endswith(g) for g in GENERIC if len(g) >= 5)


def shape_of(local: str):
    for pat, (rx, weight) in _PATTERN_RE.items():
        if rx.match(local):
            return pat, weight
    return None, 0.0


def infer_pattern(entries: list[dict], people: list[str]) -> dict | None:
    """Vote on the company's format from the person addresses it publishes.

    A *named* address (a real name on the page, or one of our founders, generates exactly this local
    part) is a full vote. An unnamed address votes by its shape only, with less weight."""
    votes: dict[str, float] = {}
    named: dict[str, int] = {}
    unnamed: dict[str, int] = {}
    sources: dict[str, list] = {}
    for e in entries:
        if e.get("kind") != "person":
            continue
        local = e["email"].split("@")[0]
        pat = e.get("pattern")
        if not pat:
            pat = next((pattern_for(local, n) for n in people if pattern_for(local, n)), None)
        if pat and pat != "{last}":
            votes[pat] = votes.get(pat, 0) + 1.0
            named[pat] = named.get(pat, 0) + 1
        else:
            pat, w = shape_of(local)
            if not pat:
                continue
            votes[pat] = votes.get(pat, 0) + w
            unnamed[pat] = unnamed.get(pat, 0) + 1
        sources.setdefault(pat, [])
        if e.get("source") and e["source"] not in sources[pat]:
            sources[pat].append(e["source"])
    if not votes:
        return None
    best = max(votes, key=votes.get)
    n_named, n_unnamed = named.get(best, 0), unnamed.get(best, 0)
    if n_named >= 2:
        conf = 0.80
    elif n_named == 1:
        conf = 0.75
    elif n_unnamed >= 2:
        conf = 0.60
    else:
        conf = 0.55
    agree = votes[best] / sum(votes.values())
    if agree < 0.6:               # the company's addresses disagree with each other
        conf -= 0.05
    return {"pattern": best, "confidence": round(conf, 2), "named": n_named, "unnamed": n_unnamed,
            "agreement": round(agree, 2), "people_addresses_seen": sum(named.values()) + sum(unnamed.values()),
            "sources": sources.get(best, [])[:5]}


def _own_published(founder_name: str, entries: list[dict]):
    """The founder's own address, published by the company: on a page next to their name, in security.txt,
    or in DNS (e.g. DMARC reports to ishan@cardboard.ai). Returns (entry, confidence) or (None, 0)."""
    from .founders import same_person

    best, conf = None, 0.0
    for e in entries:
        if e.get("kind") != "person":
            continue
        local = e["email"].split("@")[0]
        pat = pattern_for(local, founder_name)
        if e.get("name") and same_person(e["name"], founder_name):
            c = 0.95                                  # the page names this person next to the address
        elif pat and ("{last}" in pat or "{l}" in pat) and pat != "{last}":
            c = 0.95                                  # first AND last name are in the address
        elif pat == "{first}":
            c = 0.90                                  # first name only: someone with that first name owns it
        else:
            continue
        if c > conf:
            best, conf = e, c
    return best, conf


FOUNDER_INBOXES = ("founders", "founder", "cofounders", "ceo")


def find(founder: dict, company: dict, entries: list[dict], domain_pattern: dict | None) -> dict:
    domain = company.get("domain")
    res = {"founder_id": founder["id"], "email": None, "status": "none", "confidence": 0.0, "method": "",
           "mx_provider": None, "catch_all": None, "alternatives": [], "checks": [],
           "pattern_evidence": None,
           "company_contacts": sorted({e["email"] for e in entries if e.get("kind") == "generic"})[:5]}
    if domain_pattern:
        res["pattern_evidence"] = {k: domain_pattern[k] for k in
                                   ("pattern", "confidence", "named", "unnamed", "agreement", "sources")}
    if founder.get("manual_email"):
        res.update(email=founder["manual_email"], status="manual", confidence=0.9, method="human-curated")
        return res
    if not domain:
        return res
    inbox = next((e["email"] for e in entries if e["email"].split("@")[0] in FOUNDER_INBOXES), None)
    res["founders_inbox"] = inbox                 # a shared inbox the founders read, e.g. founders@bolna.ai
    own, conf = _own_published(founder["name"], entries)
    if own:
        where = own.get("source") or "its website"
        extra = "; DNS report address, so the mailbox receives mail" if own.get("deliverable") else ""
        res.update(email=own["email"], status="published", confidence=conf,
                   method=f"published by the company ({own.get('via', 'site')}: {where}){extra}")
        return res
    hosts = verify.mx_hosts(domain)
    res["mx_provider"] = verify.provider(hosts)
    if not hosts:
        res.update(status="no_mx", method="domain has no MX record")
        return res

    learned = domain_pattern["pattern"] if domain_pattern else None
    cands = candidates(founder["name"], domain, learned, company.get("team_size"))
    if not cands:
        return res

    # An address confirmed in an earlier run wins, whatever the current candidate order; known-bad ones are skipped.
    rejected = {a for _, a, _ in cands if verify.cached(a) == "invalid"}
    for pat, addr, _ in cands:
        if verify.cached(addr) == "valid":
            res.update(email=addr, status="verified", confidence=0.9, method="mailbox confirmed by an earlier check")
            res["checks"].append({"address": addr, "verdict": "valid", "by": "earlier check (cached)"})
            res["alternatives"] = [a for _, a, _ in cands if a != addr and a not in rejected][:3]
            return res
    if any(verify.cached(a) == "catch_all" for _, a, _ in cands):
        res["catch_all"] = True

    # Check the top few candidates with whatever verifiers are configured (free-tier credits are precious).
    for pat, addr, _ in [c for c in cands if c[1] not in rejected][:config.VERIFY_MAX_PER_FOUNDER]:
        if res["catch_all"]:
            break
        verdict, by = verify.check(addr)
        if verdict is None:          # no verifier available here: stop trying
            break
        res["checks"].append({"address": addr, "verdict": verdict, "by": by})
        if verdict == "valid":
            res.update(email=addr, status="verified", confidence=0.9, method=f"{by}: mailbox exists (not catch-all)")
            res["alternatives"] = [a for _, a, _ in cands if a != addr][:3]
            return res
        if verdict == "catch_all":
            res["catch_all"] = True
            break
        if verdict == "invalid":
            rejected.add(addr)

    left = [(p, a, pr) for p, a, pr in cands if a not in rejected]
    if not left:
        res.update(status="none", method="every likely address was rejected by the mail server")
        return res
    pat, addr, prior = left[0]
    if learned and pat == learned:
        res.update(email=addr, status="pattern", confidence=domain_pattern["confidence"],
                   method=f"company format {pat}@ learned from {domain_pattern['people_addresses_seen']} "
                          f"published address(es)")
    else:
        size = "larger" if (company.get("team_size") or 0) > LARGE_TEAM else "small"
        res.update(email=addr, status="guess", confidence=prior,
                   method=f"most common format at {size} startups ({pat}@); MX ok")
    if rejected:
        res["method"] += f"; ruled out {len(rejected)} address(es) the server rejected"
    if res["catch_all"]:
        res["method"] += "; catch-all domain, so no server can confirm it"
    res["alternatives"] = [a for _, a, _ in left[1:5]]
    if inbox and res["confidence"] < FOUNDERS_INBOX_CONF:
        res["fallback"] = {"email": inbox, "confidence": FOUNDERS_INBOX_CONF,
                           "why": "shared founders' inbox the company publishes; reaches a founder even if "
                                  "the personal address is wrong"}
    return res
