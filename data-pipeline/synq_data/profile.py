"""The user's side: CV (PDF/TXT) + a few answers -> a structured profile, extracted the same way as founders."""
from __future__ import annotations

import json
import re
from pathlib import Path

from .extract import extract_facts
from .gazetteer import COLLEGES, COMPANIES, SKILLS, normalize_city

HEADINGS = {
    "education": r"education|academic|academics|qualifications?|scholastic",
    "experience": r"(?:work |professional )?experience|employment|work history|internships?|career",
    "other": r"projects?|skills|technical skills|achievements|certifications?|publications|extra.?curricular|"
             r"positions? of responsibility|activities|interests|awards|honou?rs|summary|objective|languages|hobbies|"
             r"volunteering|leadership|coursework|relevant coursework",
}


def pdf_text(path: Path) -> str:
    from pypdf import PdfReader

    text = "\n".join((p.extract_text() or "") for p in PdfReader(str(path)).pages)
    if len(text.strip()) < 50:   # scanned or odd layout: try pdfplumber
        try:
            import pdfplumber

            with pdfplumber.open(str(path)) as pdf:
                text = "\n".join((p.extract_text() or "") for p in pdf.pages)
        except Exception:
            pass
    return text


def split_sections(text: str) -> dict[str, str]:
    sections: dict[str, list[str]] = {"header": []}
    current = "header"
    for line in text.splitlines():
        s = line.strip()
        if not s:
            continue
        low = re.sub(r"[^a-z ]", "", s.lower()).strip()
        if len(s) <= 40 and low and len(low.split()) <= 4:
            hit = next((k for k, rx in HEADINGS.items() if re.fullmatch(rf"(?:{rx})(?:\s+(?:and|&)?\s*\w+)?", low)), None)
            if hit:
                current = hit
                sections.setdefault(current, [])
                continue
        sections.setdefault(current, []).append(s)
    return {k: "\n".join(v) for k, v in sections.items()}


def _values(facts, kind):
    seen, out = set(), []
    for f in facts:
        if f["kind"] == kind and f["value"] not in seen:
            seen.add(f["value"])
            out.append(f)
    return out


def build_profile(cv_path: str | None = None, answers: dict | None = None) -> dict:
    answers = answers or {}
    text = ""
    if cv_path:
        p = Path(cv_path)
        text = pdf_text(p) if p.suffix.lower() == ".pdf" else p.read_text(encoding="utf-8", errors="ignore")
    sec = split_sections(text)
    src = cv_path or "answers"

    edu_text = sec.get("education") or text
    exp_text = sec.get("experience")
    facts = extract_facts(edu_text, source=src, source_type="cv", kinds=("education",))
    if exp_text:   # inside an Experience section every employer counts
        facts += extract_facts(exp_text, source=src, source_type="cv", require_employment_cue=False, kinds=("company",))
    else:
        facts += extract_facts(text, source=src, source_type="cv", kinds=("company",))
    facts += extract_facts(text + "\n" + " ".join(answers.get("interests", [])) + "\n" + answers.get("about", ""),
                           source=src, source_type="cv", kinds=("skill", "sector"))

    def add_manual(values, kind, gaz):
        for v in values or []:
            hits = gaz.find(v) if gaz else []
            canon, group = (hits[0][0], hits[0][1]) if hits else (v, "other")
            facts.append({"kind": kind, "value": canon, "group": group, "evidence": f"You said: {v}",
                          "source": "answers", "source_type": "answers"})

    add_manual(answers.get("colleges"), "education", COLLEGES)
    add_manual(answers.get("past_companies"), "company", COMPANIES)
    add_manual(answers.get("sectors"), "sector", SKILLS)

    return {
        "name": answers.get("name") or (sec.get("header", "").splitlines() or [""])[0][:60],
        "education": _values(facts, "education"),
        "companies": _values(facts, "company"),
        "skills": _values(facts, "skill"),
        "sectors": _values(facts, "sector"),
        "hometown": normalize_city(answers.get("hometown")),
        "current_city": normalize_city(answers.get("current_city")),
        "roles": [r.lower() for r in answers.get("roles", [])],          # engineering | product | design | growth | business | data
        "team_size_pref": answers.get("team_size_pref", "any"),          # early (<50) | growth (50-500) | any
        "interests": answers.get("interests", []),
        "match_text": " ".join([exp_text or "", sec.get("other", ""), " ".join(answers.get("interests", [])),
                                answers.get("about", "")])[:8000] or text[:8000],
    }


def load_answers(path: str | None) -> dict:
    return json.loads(Path(path).read_text(encoding="utf-8")) if path else {}
