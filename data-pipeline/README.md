# synQ data pipeline

Builds the database behind the cold-email tool: **Indian startups → founders → grounded facts → founder emails**,
then **ranks founders against a user's CV**. Free tools only, no API keys, and no source is used against its terms.

```bash
pip install -r requirements.txt
python run.py all --limit 200                # seed → select → enrich → founders → emails → build
python run.py import-founders seeds/commonground_founders.json   # add hand-researched founders (curation)
python run.py report                         # one row per founder: email, status, confidence, evidence
python run.py rank --cv my_cv.pdf --answers examples/answers.json --top 20
```

Outputs: `data/synq.db` (SQLite for the app), `data/out/founders.json` (the database export),
`data/out/ranked.json` (one user's ranked list with reasons), `data/stage/founders_review.csv` (the human review sheet).

## Pipeline

| Step | Module | What it does |
|---|---|---|
| 1. Seed | `companies.py` | Active Indian YC companies from the community **yc-oss** JSON (facts only: name, website, city, sector, batch, size, hiring), plus your own picks in `seeds/manual_companies.csv`. |
| 2. Select | `companies.py` | Transparent "startups I'd want to work at" score: hiring now, young, team 10–300, sector weights (`config.INDUSTRY_WEIGHTS`). Hand-picked always win. |
| 3a. Website | `website.py` | The startup's own homepage plus up to 4 about/team pages, **robots.txt enforced**. Reads founder cards, "founded by …" sentences and schema.org `founder` data, rejects testimonials ("Founder – OtherCo"), and collects emails published on the company's domain. |
| 3b. Wikidata | `wikidata.py` | CC0 data. Matches the entity only if its official website equals the company's domain, then reads founders/CEO with `educated at` and `employer`. |
| 3c. Press | `press.py` | **GDELT** open news index (≤1 request every 5 s). Headlines plus article sentences where the publisher's robots.txt allows. A name seen only in press needs two independent mentions. |
| 3d. Contacts | `contacts.py` | Addresses the company publishes: contact, privacy, terms, careers and press pages (Cloudflare-hidden addresses decoded), `/.well-known/security.txt`, **public DNS** (DMARC/TLS-RPT report addresses, SOA contact), and optionally pages found by a search API for `"@domain"`. Sorted into generic inboxes and person addresses. |
| 4. Founders | `founders.py` | Merges sources per person, extracts **grounded facts** (each with the exact sentence and URL), scores confidence, writes the review sheet, applies `curation/founders.csv`. |
| 5. Emails | `emails.py`, `verify.py` | Founder's own published address → company format learned by voting → most likely format for the company's size → checked by a chain of checkers (Reacher, SMTP, or free-tier services such as Abstract and ZeroBounce) → `founders@` backup. |
| 6. Build | `store.py` | SQLite + JSON export. |
| Rank | `profile.py`, `rank.py` | CV → profile (same extractor), then founder scoring with reasons. |

All HTTP responses are cached in `data/cache/`, so reruns cost nothing and never hit a site twice.
Each step can be rerun alone: `python run.py enrich --only press`.

## Sources and why (terms checked)

| Source | Used? | Reason |
|---|---|---|
| yc-oss (GitHub Pages JSON) | Seed list only | Community dataset with no licence. We take only company facts and credit it. |
| ycombinator.com pages | **No** | YC Terms of Use prohibit "data mining, robots, scraping". |
| Company websites | Yes | The company's own public team page. robots.txt obeyed, ≤5 pages, 1.5 s between requests. |
| Wikidata | Yes | CC0 licence, official API. |
| GDELT | Yes | Free, open news index. We follow its rate limit. |
| Google News RSS | **No** | Feed terms: personal, non-commercial use only. robots.txt disallows it. |
| GitHub | **No** | Acceptable Use Policy forbids using its data for unsolicited email. |
| LinkedIn | **No scraping** | User Agreement forbids it. We store a founder's LinkedIn URL only when a site or Wikidata publishes it, as a link for the user to open. |
| Public DNS (DMARC, TLS-RPT, SOA records) | Yes | Public by design; anyone may read DNS. Report addresses there are real, working inboxes. |
| Email checking services (Abstract, ZeroBounce, QuickEmailVerification…) | Optional | Official APIs with your own free-tier key in `.env` (never committed). They check a mailbox without sending email. |
| Hand-researched founders (`seeds/commonground_founders.json`) | Yes | 54 founders a person researched by reading public pages, each with source links. Loaded as curation. |
| Company contact/privacy pages, `security.txt` | Yes | Addresses the company publishes so people can reach it. Used only to learn its email format; employee addresses are not stored. |
| Search API (e.g. Brave), optional | Optional | Official API with your own key. We use only the result links and fetch each page ourselves, obeying robots.txt. |
| Data brokers (RocketReach, ZoomInfo, Apollo…) | **No** | They sell personal data and their terms forbid this use. Skipped even when a search returns them. |
| Manual curation | Yes | A human reads public pages normally and records facts with the source URL (`curation/founders.csv`). |

## Facts are grounded, so emails stay true

- Colleges, employers and skills come from dictionaries (`gazetteer.py`: IITs, IIMs, NITs, BITS, IIITs, top global schools, big tech, Indian unicorns, every startup in our DB) and from literal "previously at X" phrases. A fact exists only if its words are in the source text.
- An employer counts only in a sentence with an employment cue ("previously", "ex-", "worked at"…). Text in parentheses is ignored, so "(founded by X of Zomato)" doesn't make someone an ex-Zomato employee.
- Every fact keeps `evidence` (the sentence) and `source` (the URL). The email writer may only use facts that carry evidence.
- Optional LLM pass (`llm.py`, any OpenAI-compatible server such as Ollama): the model proposes facts, and any fact whose words aren't found in the text is dropped.

## Ranking against the CV (`rank.py`)

| Signal | Weight | Example reason shown to the user |
|---|---|---|
| Shared college (exact; 0.4 for the same family, e.g. both IITs) | 0.24 | "You both studied at IIT Bombay" |
| Shared past employer | 0.18 | "You both worked at Razorpay" |
| Fit: TF-IDF similarity of your experience/skills/interests vs the startup's product | 0.16 | "Your work on payments, LLM lines up with what X builds" |
| Same hometown as the founder | 0.08 | "You're both from Jaipur" |
| Shared interest or hobby | 0.08 | "You're both into chess" |
| Sector you chose | 0.09 | "X is in Fintech, a sector you picked" |
| Startup in your hometown or current city | 0.06 | "X is based in Bengaluru, your current city" |
| Hiring now | 0.06 | "X is hiring now" |
| Role fit (CTO for engineers, CEO/COO for business/product) | 0.05 | |

Adjustments: ×0.85 if the team size doesn't match your preference (early/growth), and ×(0.85–1.0) by how
confident we are in the founder record. The strongest personal reason becomes the **Connection** line.
Weights live in `config.RANK_WEIGHTS`.

## Founder emails: method, checking and cost per 1,000

Full plain-language write-up with every confidence score: **[docs/email-finding.md](docs/email-finding.md)**.

| Status | How we got it | Confidence |
|---|---|---|
| `published` | The company published this founder's own address (site, privacy page, security.txt, DNS) | 0.90–0.95 |
| `verified` | A checker confirmed the mailbox exists; not a catch-all domain | 0.90 |
| `pattern` | The company's format, learned by voting on other person addresses it publishes | 0.55–0.80 |
| `guess` | Most likely format for the company's size (`first@` ≤50 people, `first.last@` above), MX record exists | 0.40–0.45 |
| fallback | A published `founders@`-style inbox, shown next to a weaker personal address | 0.60 |
| `no_mx` | The domain receives no email | 0 |

**Latest run (7 Dec 2026):** 136 founders at 66 of 164 startups. **49 confirmed emails** (3 published + 46 verified),
4 pattern, 83 guesses. Expected correct about 60%. 30 of 56 checked domains (54%) are catch-all, where no tool can
confirm an address. Details: [docs/email-finding.md](docs/email-finding.md#results-from-our-run).

Employee addresses are used only to learn the format and are not stored in the database or export. Catch-all
domains are labelled and never reported as "verified". Discovery and MX checks cost ₹0. Checking needs either
port 25 (a small VPS or a self-hosted Reacher) or free-tier keys in `.env`.

## Human-in-the-loop curation

`python run.py founders` writes `data/stage/founders_review.csv`, one row per founder plus an empty row for each company
where no founder was found. Copy rows you fix into `curation/founders.csv`:
- `action=remove` drops a wrong person.
- `action=add` adds a founder you found.
- `;`-separated `education` / `past_companies` replace the extracted lists.
- `verified=y` marks a record you checked yourself.

Curation is applied on every run, so fixes are never lost.

## Known limitations

- JavaScript-only websites (single-page apps) give no text without a headless browser, so those companies rely on curation.
- Wikidata covers mainly well-known startups. GDELT covers companies that make the news, and it rate-limits per IP.
- Dictionary extraction misses colleges and companies not in the lists (the "previously at X" capture and the optional LLM reduce this).
- Without port 25 or a verifier key, emails are honest guesses or learned patterns with confidence, not verified addresses.
- Few startups publish a person's address (17 of 164), and over half of the checked domains are catch-all, so many founders keep a best guess plus a `founders@` backup.
- Free verification tiers are small (about 100 checks), so checking every founder takes several days of free credits, a paid verifier, or Reacher on a server with port 25.
