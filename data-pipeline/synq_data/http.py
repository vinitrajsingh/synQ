"""Polite HTTP client: robots.txt (RFC 9309), per-host rate limit, on-disk cache."""
from __future__ import annotations

import hashlib
import json
import logging
import threading
import time
import urllib.parse
import urllib.robotparser

import requests

from . import config

log = logging.getLogger("synq.http")

_session = requests.Session()
_session.headers.update({"User-Agent": config.USER_AGENT, "Accept-Language": "en-IN,en;q=0.8"})
_robots: dict[str, urllib.robotparser.RobotFileParser] = {}
_last_hit: dict[str, float] = {}
_locks_guard = threading.Lock()
_host_locks: dict[str, threading.Lock] = {}


def _host_lock(host: str) -> threading.Lock:
    with _locks_guard:
        return _host_locks.setdefault(host, threading.Lock())


def _throttle(host: str, delay: float) -> None:
    """Space out requests to one host. Thread-safe: many companies can be crawled in parallel,
    but requests to the same host still wait their turn."""
    with _host_lock(host):
        wait = _last_hit.get(host, 0.0) + delay - time.monotonic()
        if wait > 0:
            time.sleep(wait)
        _last_hit[host] = time.monotonic()


def _load_robots(base: str, host: str) -> urllib.robotparser.RobotFileParser:
    rp = urllib.robotparser.RobotFileParser()
    try:
        _throttle(host, config.CRAWL_DELAY)
        r = _session.get(base + "/robots.txt", timeout=config.TIMEOUT)
        if 400 <= r.status_code < 500:
            rp.allow_all = True
        elif r.status_code >= 500:
            rp.disallow_all = True
        else:
            rp.parse(r.text.splitlines())
    except requests.RequestException:
        rp.disallow_all = True
    return rp


def robots_allows(url: str) -> bool:
    """RFC 9309: 4xx robots.txt means allowed; 5xx or unreachable means disallowed.
    Fetched once per site, even when several threads ask at the same time."""
    parts = urllib.parse.urlsplit(url)
    base = f"{parts.scheme}://{parts.netloc}"
    rp = _robots.get(base)
    if rp is None:
        with _host_lock("robots:" + base):
            rp = _robots.get(base)
            if rp is None:
                rp = _robots[base] = _load_robots(base, parts.netloc.lower())
    return rp.can_fetch(config.UA_TOKEN, url)


def _cache_path(key_src: str):
    key = hashlib.sha1(key_src.encode("utf-8")).hexdigest()
    return config.CACHE_DIR / key[:2] / key


def get(url: str, *, params: dict | None = None, robots: bool = True, delay: float | None = None,
        as_json: bool = False, html_only: bool = True, headers: dict | None = None):
    """Fetch a URL once and cache it. Returns text / parsed JSON, or None.

    robots=False is only used for documented public APIs (yc-oss JSON, Wikidata, GDELT),
    which are governed by their API usage policies rather than crawler rules.
    """
    key_src = url + ("?" + urllib.parse.urlencode(sorted(params.items())) if params else "")
    path = _cache_path(key_src)
    if path.exists():
        body = path.read_text(encoding="utf-8")
        return json.loads(body) if as_json else body

    if robots and not robots_allows(url):
        log.info("robots.txt disallows %s", url)
        return None

    _throttle(urllib.parse.urlsplit(url).netloc.lower(), delay or config.CRAWL_DELAY)
    try:
        r = _session.get(url, params=params, timeout=config.TIMEOUT, headers=headers)
    except requests.RequestException as e:
        log.info("fetch failed %s: %s", url, e)
        return None
    if r.status_code != 200:
        log.info("HTTP %s for %s", r.status_code, url)
        return None
    ctype = r.headers.get("content-type", "")
    if not as_json and html_only and "html" not in ctype:
        return None
    if not as_json and not html_only and not any(t in ctype for t in ("html", "text/plain", "xml")):
        return None
    if not r.encoding or r.encoding.lower() == "iso-8859-1":
        r.encoding = r.apparent_encoding
    text = r.text
    if as_json:
        try:
            parsed = json.loads(text)
        except ValueError:  # e.g. GDELT's plain-text rate-limit notice
            log.info("non-JSON response from %s: %s", url, text[:120])
            return None
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8")
    return parsed if as_json else text
