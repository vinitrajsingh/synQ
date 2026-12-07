# How we find a founder's email (and how sure we are)

This explains, in plain words, how the pipeline guesses and checks a founder's work email. Every
email it produces has a **status** and a **confidence score** between 0 and 1. The rest of this page
explains what those mean and where they come from.

Code: `synq_data/contacts.py` (collect addresses), `synq_data/emails.py` (learn the format, pick the
address), `synq_data/verify.py` (check it exists). Run it with:

```bash
python run.py enrich --only contacts     # collect addresses the companies publish
python run.py emails                     # learn formats, pick and check each founder's address
python run.py build                      # write data/synq.db and data/out/founders.json
```

---

## The idea in one paragraph

Most companies give every employee an address in the same format: `rahul@acme.in`, or
`rahul.sharma@acme.in`, or `rsharma@acme.in`. If we can find **any** real person's address that the
company itself has published (on its privacy page, its security contact, a press release), we can
see which format it uses and write the founder's address the same way. Then, if we have a checker
available, we ask the company's mail server whether that mailbox exists.

## Step by step

### Step 1: Collect addresses the company has made public

We look only where the company itself chose to publish:

| Where | Why it helps | Example from our run |
|---|---|---|
| Homepage, about and team pages | Founders sometimes list their address | |
| Contact, privacy, terms, careers and press pages | Indian privacy policies must name a grievance officer, often with a personal address | `akshay@ramain.ai` on a privacy page |
| `/.well-known/security.txt` | A standard file where companies say who to tell about security bugs. At small startups this is often a founder | `ishan@cardboard.ai`, the co-founder of Cardboard |
| **Public DNS records**: DMARC and TLS-RPT report addresses, and the SOA "responsible person" | Whoever set up email at a small startup is usually a founder or the CTO. A report address must receive mail, so it is a real, working inbox. DNS is public by design. 11 of our first 60 startups had a person's address here | `ishan@cardboard.ai` (DMARC), `madhav@vahan.ai` (SOA) |
| Addresses hidden by Cloudflare's "email protection" | The page shows "[email protected]"; the real address is in the page as a simple code that browsers decode, and we decode it the same way | |
| *(Optional)* a search API for `"@company.com"` | Finds press releases, event pages and job posts. We take only the links and read each page ourselves, obeying robots.txt | |

Every address is sorted into one of two groups:
- **Generic** (`hello@`, `support@`, `careers@`, `grievance@`, …): a team inbox, not a person. These
  never teach us a format. We keep up to five as "company contacts".
- **Person** (`rahul.sharma@`, `jack@`): a real person's inbox. These teach us the format.

A person address is **named** when a real name appears next to it on the page and that name produces
exactly that address, for example "Grievance Officer: Rahul Sharma, rahul.sharma@acme.in". A named
address is strong evidence. An unnamed one (`jack@aravolta.com`) only tells us the *shape* of the
address, so it counts for less.

### Step 2: Learn the company's format by voting

Each person address casts a vote for a format:

| Kind of address | Vote weight |
|---|---|
| Named (the name produces exactly this address) | 1.0 |
| Unnamed, two parts with a dot or underscore (`x.y@`, `x_y@`) | 0.6 |
| Unnamed, one short word (`jack@`). Probably the first name, but could be `jsmith@` | 0.4 |
| Unnamed, one long word (`rahulsharma@`) | 0.3 |

The format with the most votes wins. If the company's addresses disagree a lot (the winner has under
60% of the votes), we lower the confidence by 0.05.

### Step 3: Write the founder's address, in the right order

For each founder we list possible addresses in this order:
1. **Their own address, if the company published it** (e.g. `ishan@cardboard.ai`). We stop here.
2. The **company's learned format** (from step 2).
3. **The most likely format for a company of that size.** Up to about 50 people: `first@`, because founders
   set up the email and short names are still free. Above that: `first.last@`, because big teams run out
   of short names (`harshil.mathur@razorpay.com`).
4. The other common formats, most likely first.

If the company publishes a **shared founders' inbox** (`founders@bolna.ai`), we also attach it as a
**fallback** whenever the personal address is weaker than 0.60. It reaches a founder even if our personal
guess is wrong.

We also check that the domain can receive email at all (it has an **MX record**). If it can't, the
founder gets status `no_mx` and no address.

### Step 4: Check the address exists (when a checker is available)

We try the top 3 addresses from step 3 against a **chain of checkers**, in this order, stopping at the
first clear answer:

| Checker | Cost | Needs |
|---|---|---|
| Reacher (open-source, self-hosted) | Free | A small server with port 25 open (`REACHER_URL`) |
| Our own mail-server check (SMTP `RCPT TO`) | Free | Outbound port 25 open, and `SMTP_FROM` set |
| QuickEmailVerification, **Abstract** (Email Reputation API), **ZeroBounce**, Hunter, MillionVerifier | Free-tier credits | Their API key in `.env` |

To fit free tiers, a run spends at most `VERIFY_BUDGET` paid checks (default 150), waits 1.2 s between
them, and checks the **most-trusted founders first**. A checker that errors or runs out of credits is
skipped for the rest of the run, and error messages never include keys.

Each checker answers **valid**, **invalid**, **catch-all** or **unknown**:
- **Valid**: the mailbox exists. Done, status `verified`.
- **Invalid**: no such mailbox. We cross it out and try the next address.
- **Catch-all**: the server accepts *any* address, even made-up ones, so nobody can confirm anything.
  We stop checking that domain (to save credits) and fall back to the format evidence.
- **Unknown**: we ask the next checker in the chain.

Every answer is saved in `data/cache/verify_results.json`, so we never check (or pay for) the same
address twice.

> **What we used:** port 25 is blocked on our network (tested 7 Dec 2026: Google and Zoho mail servers time
> out), so our own check and a self-hosted Reacher can't run from this laptop. We used free-tier keys for
> **Abstract** and **ZeroBounce** instead. Reacher on a small server with port 25 open is the plan for scale.

### Step 5: Throw away employee addresses

Employee addresses are used **only to learn the format**. The database and the export keep the
format, how many addresses supported it, and the pages they came from, **never the employee
addresses themselves**. We never contact employees. Raw pages stay only in the local cache
(`data/`, which is never committed).

---

## Confidence scores

| Status | What it means | Confidence |
|---|---|---|
| `published` | The company itself published this founder's address, with the full name or next to their name | **0.95** |
| `published` | Same, but only the first name matches (e.g. `ishan@` in DNS for Ishan Sharma) | **0.90** |
| `verified` | A checker confirmed the mailbox exists, and the domain is not catch-all | **0.90** |
| `manual` | A person on our team found it and added it to `curation/founders.csv` | **0.90** |
| `pattern` | Written in the company's own format. Two or more **named** addresses agree | **0.80** |
| `pattern` | One named address shows the format | **0.75** |
| `pattern` | Two or more **unnamed** addresses have the same shape | **0.60** |
| `pattern` | One unnamed address | **0.55** |
| `guess` | No evidence from the company. Small team (≤50): `first@domain`, and the domain receives mail | **0.45** |
| `guess` | No evidence. Larger team (>50): `first.last@domain` | **0.40** |
| fallback | A `founders@` / `ceo@` inbox the company publishes, shown next to a weaker personal address | **0.60** |
| `guess` | A less common format (used only when better ones were ruled out) | 0.05–0.30 |
| `no_mx` | The domain can't receive email | 0 |

- If the company's addresses disagree with each other, a `pattern` score drops by 0.05.
- **Catch-all doesn't change the score.** It means we *couldn't* check, not that the address is wrong. The
  method text says "catch-all domain" so the user can see it.
- If a checker rejects some addresses, the method text says so ("ruled out 2 addresses").

**How to read the scores in the app:**
- **0.9 and above:** safe to send.
- **0.55–0.8:** very likely right. Show it as "likely" and keep the alternatives visible.
- **0.45 and below:** a best guess. Show the alternatives and a "verify first" hint.

**Where the numbers come from:** these are our judgement, not a measurement. They are based on how
often each kind of evidence is right in practice: a published address is nearly certain, and a named
format is strong but founders sometimes use a different format from their staff. To make them more
accurate later, take founders whose address we know for sure, hide it, run the pipeline, and count how
often each status was right. Then adjust the numbers in `emails.py`.

---

## What we never do (and why)

| We don't | Because |
|---|---|
| Read emails from GitHub commits | GitHub's Acceptable Use Policy forbids using its data for unsolicited email |
| Scrape LinkedIn | LinkedIn's User Agreement forbids scraping |
| Read data-broker sites (RocketReach, ZoomInfo, Apollo, …) even if a search returns them | They sell personal data, and their terms forbid this use |
| Probe Gmail or Outlook signup and reset pages to see if an account exists | It misuses those services. Tools like holehe do this; we don't |
| Use stealth browsers or ignore robots.txt | Every site's rules deserve respect |
| Keep employee addresses | Collect only what we need (the DPDP Act's spirit), and never contact them |

---

## Cost per 1,000 founders

| Part | Cost |
|---|---|
| Collecting addresses from company sites, security.txt, MX lookups | ₹0 (our own polite crawler; about 8 pages per company) |
| Optional search API | Within a free tier for small runs; check the provider's current limits |
| Checking with Reacher or our own SMTP check | A small server with port 25 open: a few dollars a month, enough for many thousands of checks |
| Checking with paid services | At most 3 checks per founder; the cache and the catch-all shortcut usually cut this a lot. Free tiers are small, so check current prices before quoting numbers |
| Human review | About 10 minutes per 50 founders, mainly for the guesses |

---

## Results from our run

**Latest run: 7 Dec 2026.** 164 active Indian YC startups. 136 founders at 66 of them: 106 found automatically
on company websites, plus 54 researched by hand (imported from CommonGround, each with source links; some
people were found both ways). Checked with Abstract (98 checks) and ZeroBounce (1 check), capped at 100.

### Founder emails

| Status | Founders | Confidence |
|---|---|---|
| `published`: the company published the founder's own address | **3** (Clueso, Optifye.ai, Cardboard) | 0.90–0.95 |
| `verified`: a checker confirmed the mailbox exists, not catch-all | **46** | 0.90 |
| `pattern`: company format learned, not yet checked | 4 | 0.55–0.75 |
| `guess`: not confirmed | 83 | 0.40–0.45 |
| **Confirmed in total (published + verified)** | **49 of 136 (36%)** | |
| **Expected correct (sum of all confidence scores)** | **81 of 136 (60%)** | |

Earlier, with no checker: 1 confirmed of 56, expected correct 47%.

Examples of confirmed addresses: `harshil.mathur@razorpay.com`, `aadit.palicha@zeptonow.com`,
`kush@fampay.in`, `reeju@cashfree.com`, `lakshya@lab0.ai`, and `madhav@vahan.ai`. That last one came
from Vahan's **DNS record** before any checker ran, and the checker then confirmed it. Full list with
evidence: `data/out/email_report.csv` (run `python run.py report`).

### What the checks taught us

- **Small teams (≤50 people) use `first@`:** all 22 confirmed addresses at small startups were `first@`.
- **Bigger teams are mixed:** of 24 confirmed, 13 were `first.last@` and 11 were still `first@`. Founders
  keep the short address even after the company grows, which is why we try both, in that order.
- **Our first guess was right 35 times out of 46 (76%)**, and the second guess for the other 11.
- **23 wrong guesses were caught** ("no such mailbox") and replaced with the next candidate, so they
  will never bounce.
- **Catch-all is the real wall:** **30 of 56 checked domains (54%) accept any address**, almost all on
  Google Workspace. That's higher than the 20–35% that verification vendors report for Workspace. No
  checker, paid or free, can confirm an address there. Those 58 founders keep their best guess plus the
  `founders@` backup where the company publishes one.
- **25 founders weren't checked yet**, because we hit the 100-check cap.

### Collecting addresses (steps 1–2)

- **17 of 164 startups** publish a real person's address on their own domain or in DNS. **11 of the
  first 60** had one in DNS alone (DMARC or SOA), which was our most productive new source.
- **15 company formats learned.** 14 of them are `first@`.
- Correctly thrown out as "not a person": team inboxes (`hello@`, `grievance@`), compound inboxes
  (`usersupport@`, `infosec@`), an example address in a sign-up form, and app subdomains (`…@northwind.ramain.ai`).
- No employee address appears in `data/synq.db`, `data/out/founders.json` or `domain_patterns.json`.

### Credits used, and what it would cost at scale

- **Abstract:** about 98 free checks, then it stopped (error 422, most likely the free allowance used up).
  **ZeroBounce:** 4 free credits, 1 used.
- **About 2.2 checks per founder** on average (stop at the first confirmed address, skip catch-all
  domains), so **1,000 founders need about 2,200 checks**.
- Options for that: free tiers spread over days or weeks (QuickEmailVerification lists about 100 a day), or Reacher on
  a small server with port 25 open (a few dollars a month, unlimited), or a paid verifier (check
  current prices; comparison sites list roughly $4–8 per 1,000 checks).

### Next steps

1. Check the remaining 25 founders when credits refresh, or add a QuickEmailVerification key.
2. Run Reacher on a small server with port 25 open, for unlimited checks.
3. Add founders for the 98 startups where none were found yet. Their DNS and site addresses are already
   collected, so each name becomes an email straight away.

---

## Files

| File | What's in it |
|---|---|
| `data/stage/enrich_contacts.json` | Addresses found per company (local working file, never committed) |
| `data/stage/domain_patterns.json` | Each company's learned format, vote counts and source pages: **no addresses** |
| `data/stage/emails.json` | Each founder's address, status, confidence, method, alternatives and checks |
| `data/cache/verify_results.json` | Every checker answer, so nothing is checked twice |
| `data/synq.db` → `emails` table | Same as `emails.json`, for the app |
