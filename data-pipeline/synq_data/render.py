"""Render JavaScript-built pages with a real (headless) browser, for sites whose HTML is an empty shell.

Same rules as http.get: robots.txt is checked first, the browser identifies itself with our
User-Agent (no stealth, no fingerprint tricks), one page at a time with the crawl delay, and the
rendered HTML is cached so a page is never rendered twice.
"""
from __future__ import annotations

import atexit
import hashlib
import logging
import time
import urllib.parse
from concurrent.futures import ThreadPoolExecutor

from . import config, http

log = logging.getLogger("synq.render")

_pw = None
_browser = None
# Playwright's sync API must stay on the thread that started it, so all rendering runs on one worker
# thread; crawler threads just hand URLs to it.
_worker = ThreadPoolExecutor(max_workers=1, thread_name_prefix="render")


def _start():
    global _pw, _browser
    if _browser is None:
        from playwright.sync_api import sync_playwright
        _pw = sync_playwright().start()
        _browser = _pw.chromium.launch()
        atexit.register(shutdown)
    return _browser


def _stop_now():
    global _pw, _browser
    try:
        if _browser:
            _browser.close()
        if _pw:
            _pw.stop()
    except Exception:
        pass
    _browser = _pw = None


def shutdown():
    """Close the browser on its own thread. Safe to call more than once, or at interpreter exit."""
    if _browser is None:
        return
    try:
        _worker.submit(_stop_now).result(timeout=30)
    except Exception:  # worker already shut down at exit: the process is ending anyway
        pass


def render(url: str) -> str | None:
    return _worker.submit(_render, url).result()


def _render(url: str) -> str | None:
    key = hashlib.sha1(("render:" + url).encode()).hexdigest()
    path = config.CACHE_DIR / key[:2] / key
    if path.exists():
        return path.read_text(encoding="utf-8")
    if not http.robots_allows(url):
        log.info("robots.txt disallows %s", url)
        return None
    try:
        browser = _start()
    except Exception as e:        # playwright or chromium not installed: skip quietly
        log.info("browser unavailable (%s); run: python -m playwright install chromium", e)
        return None
    http._throttle(urllib.parse.urlsplit(url).netloc.lower(), config.CRAWL_DELAY)
    page = browser.new_page(user_agent=config.USER_AGENT)
    try:
        resp = page.goto(url, wait_until="networkidle", timeout=30000)
        if not resp or resp.status != 200:
            return None
        time.sleep(1.0)
        html = page.content()
    except Exception as e:
        log.info("render failed %s: %s", url, e)
        return None
    finally:
        page.close()
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(html, encoding="utf-8")
    return html
