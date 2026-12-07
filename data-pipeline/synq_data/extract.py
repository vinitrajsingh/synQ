"""Turn free text (bios, team pages, press sentences, CVs) into grounded facts.

Every fact keeps the sentence it came from ("evidence") and the source URL, so the
email writer can only use things that are actually written somewhere.
"""
from __future__ import annotations

import re

from .gazetteer import COLLEGES, COMPANIES, SKILLS

# A company mention only counts as a past employer when the sentence says so.
EMPLOYMENT_CUE = re.compile(
    r"\bex-|\b(former|formerly|previous|previously|earlier|prior|worked|working|stint|alum|alumnus|alumna|"
    r"alumni|spent|led|joined|left|quit|served|engineer at|engineer @|PM at|product manager|analyst|"
    r"consultant|intern|founding (?:engineer|member|team)|early (?:employee|engineer)|before (?:founding|starting)|"
    r"was at|was an?|career|experience at|built .* at|head of|VP|SDE|SWE)\b", re.I)

_SENT_SPLIT = re.compile(r"(?<=[.!?])\s+(?=[A-Z0-9\"'(])|\n+|\s+[•·|]\s+")


def sentences(text: str):
    for s in _SENT_SPLIT.split(text or ""):
        s = re.sub(r"\s+", " ", s).strip()
        if len(s) >= 3:
            yield s


def _fact(kind, value, group, evidence, source, source_type):
    return {"kind": kind, "value": value, "group": group, "evidence": evidence[:300],
            "source": source, "source_type": source_type}


def extract_facts(text: str, *, source: str, source_type: str, exclude_companies=(),
                  require_employment_cue: bool = True, kinds=("education", "company", "skill", "sector")):
    exclude = {e.lower() for e in exclude_companies if e}
    facts, seen = [], set()
    for sent in sentences(text):
        if "education" in kinds:
            for canon, group, _, _ in COLLEGES.find(sent):
                key = ("education", canon)
                if key not in seen:
                    seen.add(key)
                    facts.append(_fact("education", canon, group, sent, source, source_type))
        if "company" in kinds and (not require_employment_cue or EMPLOYMENT_CUE.search(sent)):
            sent_np = re.sub(r"\([^)]*\)", "", sent)
            for canon, group, _, _ in COMPANIES.find(sent_np):
                if canon.lower() in exclude:
                    continue
                key = ("company", canon)
                if key not in seen:
                    seen.add(key)
                    facts.append(_fact("company", canon, group, sent, source, source_type))
            for f in employer_phrases(sent_np, exclude):
                known = COMPANIES.find(f["value"])
                if known:          # already captured above under its canonical name
                    continue
                key = ("company", f["value"])
                if key not in seen:
                    seen.add(key)
                    facts.append({**f, "source": source, "source_type": source_type})
        for canon, group, _, _ in SKILLS.find(sent):
            kind = "sector" if group == "sector" else "skill"
            if kind not in kinds:
                continue
            key = (kind, canon)
            if key not in seen:
                seen.add(key)
                facts.append(_fact(kind, canon, group, sent, source, source_type))
    return facts


_ORG = r"[A-Z][A-Za-z0-9.&'’\-]+(?:\s+[A-Z][A-Za-z0-9.&'’\-]+){0,2}"
EMPLOYER_PHRASE = re.compile(
    rf"\b(?:previously|formerly|earlier|before that)?\s*(?:at|with|@)\s+({_ORG}(?:\s*(?:,|and|&)\s*{_ORG})*)"
    rf"|\bex-({_ORG})")
_NOT_ORG = {"The", "A", "An", "Our", "Their", "His", "Her", "India", "Bengaluru", "Bangalore", "Mumbai", "Delhi",
            "Computer", "Science", "Engineering", "Fortune", "Big", "Four", "Series", "Y", "YC", "Scale", "Home",
            "Company", "Co", "Co.", "Inc", "Ltd", "LLP"}


def employer_phrases(text: str, exclude=()):
    """Unknown employers written literally after a cue: 'Previously at Emergent and Cohesity', 'ex-Swiggy'.
    Grounded by construction (the name is copied from the text); group 'other'."""
    exclude = {e.lower() for e in exclude if e}
    out = []
    for sent in sentences(text):
        if not EMPLOYMENT_CUE.search(sent):
            continue
        for m in EMPLOYER_PHRASE.finditer(sent):
            chunk = m.group(1) or m.group(2)
            for org in re.split(r"\s*(?:,|\band\b|&)\s*", chunk):
                org = org.strip(" .")
                if org and org.split()[0] not in _NOT_ORG and org.lower() not in exclude and len(org) > 2 \
                        and not COLLEGES.find(org):
                    out.append(_fact("company", org, "other", sent, "", ""))
    return out


def merge_facts(*fact_lists):
    """Dedupe by (kind, value); keep every source so the UI can show them all."""
    merged: dict[tuple, dict] = {}
    for facts in fact_lists:
        for f in facts or []:
            key = (f["kind"], f["value"])
            if key not in merged:
                merged[key] = {**f, "sources": [f["source"]]}
            elif f["source"] not in merged[key]["sources"]:
                merged[key]["sources"].append(f["source"])
    return list(merged.values())
