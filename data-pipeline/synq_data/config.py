"""Central settings. Everything tunable lives here so the Doc can point at one file."""
from __future__ import annotations

import os
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

try:  # optional: read .env if python-dotenv is installed
    from dotenv import load_dotenv

    load_dotenv(ROOT / ".env")
except ImportError:  # pragma: no cover
    pass

DATA = ROOT / "data"
CACHE_DIR = DATA / "cache"      # raw HTTP responses, so reruns never re-fetch
STAGE = DATA / "stage"          # intermediate JSON per step
OUT = DATA / "out"              # final exports the app reads
DB_PATH = DATA / "synq.db"
SEEDS = ROOT / "seeds"
CURATION = ROOT / "curation"

# --- Politeness -------------------------------------------------------------
UA_TOKEN = "synQ-research-bot"
USER_AGENT = f"{UA_TOKEN}/0.1 (student prototype; obeys robots.txt; low volume)"
CRAWL_DELAY = 1.5          # seconds between requests to the same host
GDELT_DELAY = 8.0          # GDELT asks for at most one request every 5 s; we leave margin
WIKIDATA_DELAY = 1.0
TIMEOUT = 20
MAX_PAGES_PER_SITE = 5     # homepage + up to 4 about/team pages
MAX_ARTICLES_PER_COMPANY = 3
FETCH_ARTICLES = os.getenv("FETCH_ARTICLES", "1") == "1"   # only where robots.txt allows

# --- Sources ------------------------------------------------------------------
# yc-oss is a community dataset on GitHub Pages. We use it only as a seed list of
# company facts (name, website, city, sector). We never fetch ycombinator.com,
# whose Terms of Use prohibit scraping.
YC_OSS_URL = "https://yc-oss.github.io/api/companies/all.json"
GDELT_URL = "https://api.gdeltproject.org/api/v2/doc/doc"
GDELT_START = "20200101000000"
WIKIDATA_API = "https://www.wikidata.org/w/api.php"
WIKIDATA_SPARQL = "https://query.wikidata.org/sparql"

# --- Company selection ("startups I would want to work at") -------------------
SELECT_TOP = int(os.getenv("SELECT_TOP", "100"))
INDUSTRY_WEIGHTS = {  # edit to taste; documented in the Doc
    "B2B": 2, "Fintech": 2, "Healthcare": 1, "Education": 1, "Consumer": 1,
    "Industrials": 1, "Real Estate and Construction": 0,
}

# --- Optional LLM extraction (any OpenAI-compatible server, e.g. Ollama) --------
LLM_BASE_URL = os.getenv("LLM_BASE_URL", "")        # e.g. http://localhost:11434/v1
LLM_MODEL = os.getenv("LLM_MODEL", "qwen2.5:7b-instruct")
LLM_API_KEY = os.getenv("LLM_API_KEY", "ollama")     # never commit real keys

# --- Email verification -------------------------------------------------------
SMTP_VERIFY = os.getenv("SMTP_VERIFY", "auto")       # auto | on | off
SMTP_FROM = os.getenv("SMTP_FROM", "")               # a mailbox you own; required for SMTP checks
SMTP_HELO = os.getenv("SMTP_HELO", "localhost")
REACHER_URL = os.getenv("REACHER_URL", "")           # self-hosted reacherhq/backend, optional

# Verification chain: each address is tried on these in order until one gives a clear answer
# (valid / invalid / catch-all). Paid-service steps run only if their free-tier key is in .env.
VERIFY_ORDER = [v.strip() for v in os.getenv(
    "VERIFY_ORDER", "reacher,smtp,quickemailverification,abstract,zerobounce,hunter,millionverifier").split(",") if v.strip()]
VERIFY_MAX_PER_FOUNDER = int(os.getenv("VERIFY_MAX_PER_FOUNDER", "3"))   # saves free credits
VERIFY_BUDGET = int(os.getenv("VERIFY_BUDGET", "150"))        # max paid-service checks per run (free tiers are small)
VERIFY_API_DELAY = float(os.getenv("VERIFY_API_DELAY", "1.2"))  # seconds between API calls (Abstract free: ~1/s)
HUNTER_API_KEY = os.getenv("HUNTER_API_KEY", "")
MILLIONVERIFIER_API_KEY = os.getenv("MILLIONVERIFIER_API_KEY", "")
QEV_API_KEY = os.getenv("QEV_API_KEY", "")                   # QuickEmailVerification
ZEROBOUNCE_API_KEY = os.getenv("ZEROBOUNCE_API_KEY", "")
ABSTRACT_API_KEY = os.getenv("ABSTRACT_API_KEY", "")         # Abstract Email Reputation API

# --- Learning a company's email format ------------------------------------------
CONTACT_PAGES_MAX = 6      # contact / privacy / terms / careers / press pages per company
# Optional: a web search API to find other public pages that mention "@domain". We only take
# the result URLs, then fetch each page ourselves with robots.txt obeyed.
BRAVE_API_KEY = os.getenv("BRAVE_API_KEY", "")
SEARCH_MAX_PAGES = int(os.getenv("SEARCH_MAX_PAGES", "4"))

# --- Ranking weights (sum to 1.0) ---------------------------------------------
RANK_WEIGHTS = {
    "college": 0.24,   # shared college (exact), partial for same family e.g. both IITs
    "company": 0.18,   # shared past employer
    "fit": 0.16,       # text similarity: user's skills/interests vs the startup's product
    "hometown": 0.08,  # founder is from the user's hometown
    "interest": 0.08,  # a shared interest or hobby (chess, running, open source...)
    "sector": 0.09,    # user's chosen sectors vs startup industry/tags
    "city": 0.06,      # startup is in the user's hometown or current city
    "hiring": 0.06,    # startup is hiring now
    "role": 0.05,      # CTO for engineers, CEO/COO for business/product folks
}

for _d in (CACHE_DIR, STAGE, OUT, CURATION, SEEDS):
    _d.mkdir(parents=True, exist_ok=True)
