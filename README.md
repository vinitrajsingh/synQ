# synQ

Outreach tool for Indian startups: finds founders, verifies their emails, ranks them by what you share, and drafts
personal cold emails.

Most cold emails fail because they could be sent to anyone. synQ starts from what you actually have in common with a
founder (a college, a past company, a hometown, an interest) and only writes what it can back up with a source.

## What's inside

| Folder | What it is |
|---|---|
| [`data-pipeline/`](data-pipeline) | Python pipeline that builds the database: Indian startups, their founders, facts about each founder with the sentence and link they came from, and founder emails with a confidence score |
| [`web/`](web) | Next.js app: sign up, add your CV, see founders ranked for you, review a drafted email beside their profile, test-send it to yourself and track replies |

## How it works

1. **Startups:** active Indian startups from the open yc-oss dataset, plus your own picks.
2. **Founders:** read from each startup's own website (robots.txt respected), Wikidata and press, then reviewed by hand.
3. **Emails:** learned from the addresses a company publishes (its site, `security.txt`, DMARC and SOA records), guessed
   by team size when nothing is published, and checked against the mail server where possible. Every address carries a
   status and a confidence score. See [`data-pipeline/docs/email-finding.md`](data-pipeline/docs/email-finding.md).
4. **Matching:** your CV is read with the same dictionaries as the founders, and every point of the ranking comes with a
   reason you can see.
5. **Writing:** drafts only use shared facts that have a source. Sends go to your own inbox first.

## Run it

```bash
# data pipeline (Python 3.10+)
cd data-pipeline
pip install -r requirements.txt
python run.py all --limit 200
python run.py export-web          # hand the data to the web app

# web app (Node 20+)
cd ../web
npm install
npm run dev                       # http://localhost:3000
```

Details and deployment notes are in each folder's README.

## Principles

- Public sources only. No LinkedIn scraping, no GitHub commit emails, no data brokers.
- Every fact keeps its source, and drafts never claim common ground that isn't there.
- Nothing is sent to a founder from the app. You stay in control of what goes out.
