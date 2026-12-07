"""Optional LLM extraction through any OpenAI-compatible server (Ollama, llama.cpp, vLLM, Groq).

Off unless LLM_BASE_URL is set. The model may only *propose* facts; a fact survives only
if its words appear in the source text (grounding check), so it cannot invent a college
or an employer. Dictionary extraction in extract.py stays the source of truth.
"""
from __future__ import annotations

import json
import logging
import re

import requests

from . import config

log = logging.getLogger("synq.llm")

PROMPT = """Extract facts about the person {name} from the text. Return JSON only:
{{"education": [college names], "past_companies": [employer names, not {company}], "skills": [short skill names]}}
Use only names written in the text. If unsure, leave the list empty.

TEXT:
{text}"""


def enabled() -> bool:
    return bool(config.LLM_BASE_URL)


def _grounded(value: str, text: str) -> str | None:
    """Return the sentence that contains every significant word of value, else None."""
    words = [w for w in re.findall(r"[A-Za-z0-9&.]+", value) if len(w) > 2 or w.isupper()]
    if not words:
        return None
    for sent in re.split(r"(?<=[.!?])\s+|\n+", text):
        low = sent.lower()
        if all(w.lower() in low for w in words):
            return sent.strip()
    return None


def extract(name: str, company: str, text: str, source: str):
    if not enabled() or not text.strip():
        return []
    try:
        r = requests.post(
            config.LLM_BASE_URL.rstrip("/") + "/chat/completions",
            headers={"Authorization": f"Bearer {config.LLM_API_KEY}"},
            json={"model": config.LLM_MODEL, "temperature": 0,
                  "response_format": {"type": "json_object"},
                  "messages": [{"role": "user", "content": PROMPT.format(name=name, company=company, text=text[:6000])}]},
            timeout=120,
        )
        r.raise_for_status()
        data = json.loads(r.json()["choices"][0]["message"]["content"])
    except (requests.RequestException, KeyError, ValueError) as e:
        log.warning("LLM extraction failed for %s: %s", name, e)
        return []
    facts = []
    for kind, key in (("education", "education"), ("company", "past_companies"), ("skill", "skills")):
        for value in data.get(key) or []:
            if not isinstance(value, str) or (kind == "company" and value.lower() == company.lower()):
                continue
            evidence = _grounded(value, text)
            if evidence:  # drop anything the model could not point to
                facts.append({"kind": kind, "value": value.strip(), "group": "llm", "evidence": evidence[:300],
                              "source": source, "source_type": "llm-grounded"})
    return facts
