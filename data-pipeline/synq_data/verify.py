"""Does this mailbox exist? A chain of checkers, tried in config.VERIFY_ORDER until one gives a clear answer.

  reacher                 self-hosted check-if-email-exists server (REACHER_URL)          free
  smtp                    our own RCPT TO check; needs outbound port 25 and SMTP_FROM     free
  quickemailverification, abstract, zerobounce, hunter, millionverifier
                          free-tier API credits; used only when their key is in .env

Answers: valid | invalid | catch_all | unknown. None means no checker is available here.
Results are saved in data/cache/verify_results.json so an address is never checked (or paid for) twice,
and once a domain is known to be catch-all we stop spending checks on it. Paid-service checks are
capped per run (VERIFY_BUDGET) and spaced out (VERIFY_API_DELAY) to fit free tiers.
"""
from __future__ import annotations

import json
import logging
import random
import smtplib
import socket
import string
import time

import requests

from . import config

log = logging.getLogger("synq.verify")

_CACHE_FILE = config.CACHE_DIR / "verify_results.json"
_cache: dict | None = None
_mx_cache: dict[str, list[str]] = {}
_catch_all_domains: dict[str, bool] = {}
_dead: set[str] = set()            # checkers that failed or ran out of credits during this run
_smtp_port_open: bool | None = None
_api_calls = 0                     # paid-service checks spent in this run
FREE_CHECKERS = {"reacher", "smtp"}


# ----------------------------------------------------------------------------- DNS
def mx_hosts(domain: str) -> list[str]:
    if domain in _mx_cache:
        return _mx_cache[domain]
    try:
        import dns.resolver
        ans = dns.resolver.resolve(domain, "MX", lifetime=10)
        hosts = [str(r.exchange).rstrip(".") for r in sorted(ans, key=lambda r: r.preference)]
    except Exception:  # NXDOMAIN, NoAnswer, timeout
        hosts = []
    _mx_cache[domain] = hosts
    return hosts


def provider(hosts: list[str]) -> str:
    h = " ".join(hosts).lower()
    for key, label in (("google", "Google Workspace"), ("outlook", "Microsoft 365"), ("zoho", "Zoho Mail"),
                       ("secureserver", "GoDaddy"), ("mimecast", "Mimecast"), ("proofpoint", "Proofpoint")):
        if key in h:
            return label
    return "other" if hosts else "none"


# ----------------------------------------------------------------------------- checkers
def _reacher(addr):
    if not config.REACHER_URL:
        return None
    r = requests.post(config.REACHER_URL.rstrip("/") + "/v0/check_email", json={"to_email": addr}, timeout=60)
    data = r.json()
    reach = data.get("is_reachable")
    if reach == "safe":
        return "valid"
    if reach == "invalid":
        return "invalid"
    if reach == "risky" and (data.get("smtp") or {}).get("is_catch_all"):
        return "catch_all"
    return "unknown"


def _smtp(addr):
    global _smtp_port_open
    if config.SMTP_VERIFY == "off" or not config.SMTP_FROM:
        return None
    domain = addr.split("@")[1]
    hosts = mx_hosts(domain)
    if not hosts:
        return "invalid"
    if _smtp_port_open is None:
        try:
            socket.create_connection((hosts[0], 25), timeout=6).close()
            _smtp_port_open = True
        except OSError:
            log.info("outbound port 25 is blocked here; SMTP checks are off")
            _smtp_port_open = False
    if not _smtp_port_open:
        return None
    rnd = "".join(random.choices(string.ascii_lowercase, k=14)) + "@" + domain
    with smtplib.SMTP(hosts[0], 25, timeout=12) as s:
        s.ehlo(config.SMTP_HELO)
        s.mail(config.SMTP_FROM)
        if s.rcpt(rnd)[0] == 250:          # accepts a random address: catch-all, nothing can be confirmed
            return "catch_all"
        code = s.rcpt(addr)[0]
    if code == 250:
        return "valid"
    if code in (550, 551, 553):
        return "invalid"
    return "unknown"


def _quickemailverification(addr):
    if not config.QEV_API_KEY:
        return None
    r = requests.get("https://api.quickemailverification.com/v1/verify", timeout=30,
                     params={"email": addr, "apikey": config.QEV_API_KEY})
    data = r.json() or {}
    if str(data.get("accept_all")).lower() == "true":
        return "catch_all"
    return {"valid": "valid", "invalid": "invalid"}.get(data.get("result"), "unknown")


def _abstract(addr):
    """Abstract's Email Reputation API (their newer product; it includes an SMTP-level mailbox check)."""
    if not config.ABSTRACT_API_KEY:
        return None
    r = requests.get("https://emailreputation.abstractapi.com/v1/", timeout=30,
                     params={"api_key": config.ABSTRACT_API_KEY, "email": addr})
    r.raise_for_status()
    data = r.json() or {}
    if (data.get("email_quality") or {}).get("is_catchall"):
        return "catch_all"
    status = (data.get("email_deliverability") or {}).get("status")
    return {"deliverable": "valid", "undeliverable": "invalid"}.get(status, "unknown")


def _zerobounce(addr):
    if not config.ZEROBOUNCE_API_KEY:
        return None
    r = requests.get("https://api.zerobounce.net/v2/validate", timeout=30,
                     params={"api_key": config.ZEROBOUNCE_API_KEY, "email": addr, "ip_address": ""})
    data = r.json() or {}
    if data.get("error"):                  # e.g. out of credits: treat as a failed checker
        raise ValueError("zerobounce error")
    return {"valid": "valid", "invalid": "invalid", "catch-all": "catch_all"}.get(data.get("status"), "unknown")


def _hunter(addr):
    if not config.HUNTER_API_KEY:
        return None
    r = requests.get("https://api.hunter.io/v2/email-verifier", timeout=30,
                     params={"email": addr, "api_key": config.HUNTER_API_KEY})
    r.raise_for_status()
    status = ((r.json() or {}).get("data") or {}).get("status")
    return {"valid": "valid", "invalid": "invalid", "accept_all": "catch_all"}.get(status, "unknown")


def _millionverifier(addr):
    if not config.MILLIONVERIFIER_API_KEY:
        return None
    r = requests.get("https://api.millionverifier.com/api/v3/", timeout=30,
                     params={"api": config.MILLIONVERIFIER_API_KEY, "email": addr, "timeout": 10})
    res = (r.json() or {}).get("result")
    return {"ok": "valid", "invalid": "invalid", "catch_all": "catch_all"}.get(res, "unknown")


CHECKERS = {"reacher": _reacher, "smtp": _smtp, "quickemailverification": _quickemailverification,
            "abstract": _abstract, "zerobounce": _zerobounce, "hunter": _hunter,
            "millionverifier": _millionverifier}
_KEYS = {"quickemailverification": "QEV_API_KEY", "abstract": "ABSTRACT_API_KEY",
         "zerobounce": "ZEROBOUNCE_API_KEY", "hunter": "HUNTER_API_KEY",
         "millionverifier": "MILLIONVERIFIER_API_KEY"}


# ----------------------------------------------------------------------------- chain
def _load_cache():
    global _cache
    if _cache is None:
        _cache = json.loads(_CACHE_FILE.read_text(encoding="utf-8")) if _CACHE_FILE.exists() else {}
    return _cache


def _save_cache():
    _CACHE_FILE.write_text(json.dumps(_cache, indent=1), encoding="utf-8")


def available() -> list[str]:
    """Checkers that could run here (keys/settings present). SMTP is listed but may still find port 25 shut."""
    ok = []
    for name in config.VERIFY_ORDER:
        if name in _dead or name not in CHECKERS:
            continue
        if name == "reacher" and config.REACHER_URL:
            ok.append(name)
        elif name == "smtp" and config.SMTP_FROM and config.SMTP_VERIFY != "off" and _smtp_port_open is not False:
            ok.append(name)
        elif name in _KEYS and getattr(config, _KEYS[name], ""):
            ok.append(name)
    return ok


def cached(addr: str):
    """An earlier run's verdict for this exact address, or None. Free: no service is called."""
    hit = _load_cache().get(addr.lower())
    return hit["verdict"] if hit else None


def check(addr: str):
    """Returns (verdict, checker) or (None, None) when nothing can check addresses here."""
    global _api_calls
    addr = addr.lower()
    domain = addr.split("@")[1]
    cache = _load_cache()
    if addr in cache:
        return cache[addr]["verdict"], cache[addr]["by"] + " (cached)"
    if _catch_all_domains.get(domain):
        return "catch_all", "earlier check on this domain"
    names = [n for n in available() if n in FREE_CHECKERS or _api_calls < config.VERIFY_BUDGET]
    if not names:
        return None, None
    verdict, by = "unknown", None
    for name in names:
        if name not in FREE_CHECKERS:
            if _api_calls >= config.VERIFY_BUDGET:
                continue
            _api_calls += 1
            time.sleep(config.VERIFY_API_DELAY)
        try:
            v = CHECKERS[name](addr)
        except (requests.RequestException, smtplib.SMTPException, OSError, ValueError) as e:
            # never log the exception text: request URLs carry the API key
            code = getattr(getattr(e, "response", None), "status_code", "")
            log.info("%s failed for %s (%s %s); skipping it for the rest of this run", name, addr,
                     type(e).__name__, code)
            _dead.add(name)
            continue
        if v is None:
            continue
        verdict, by = v, name
        if v != "unknown":
            break
    if by is None:
        return None, None
    if verdict == "catch_all":
        _catch_all_domains[domain] = True
    cache[addr] = {"verdict": verdict, "by": by, "at": time.strftime("%Y-%m-%d")}
    _save_cache()
    return verdict, by
