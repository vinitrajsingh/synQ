import "server-only";
import type { Fact } from "./types";
import { COLLEGES, COMPANIES, SKILLS } from "./gazetteer";

/** Same rules as data-pipeline/synq_data/extract.py: every fact keeps the sentence it came from. */

// A company mention only counts as a past employer when the sentence says so.
const EMPLOYMENT_CUE = new RegExp(
  String.raw`\bex-|\b(former|formerly|previous|previously|earlier|prior|worked|working|stint|alum|alumnus|alumna|` +
    String.raw`alumni|spent|led|joined|left|quit|served|engineer at|engineer @|PM at|product manager|analyst|` +
    String.raw`consultant|intern|founding (?:engineer|member|team)|early (?:employee|engineer)|before (?:founding|starting)|` +
    String.raw`was at|was an?|career|experience at|built .* at|head of|VP|SDE|SWE)\b`,
  "i",
);

const SENT_SPLIT = /(?<=[.!?])\s+(?=[A-Z0-9"'(])|\n+|\s+[•·|]\s+/;

export function sentences(text: string): string[] {
  return (text || "")
    .split(SENT_SPLIT)
    .map((s) => (s ?? "").replace(/\s+/g, " ").trim())
    .filter((s) => s.length >= 3);
}

const ORG = String.raw`[A-Z][A-Za-z0-9.&'’\-]+(?:\s+[A-Z][A-Za-z0-9.&'’\-]+){0,2}`;
const EMPLOYER_PHRASE = new RegExp(
  String.raw`\b(?:previously|formerly|earlier|before that)?\s*(?:at|with|@)\s+(${ORG}(?:\s*(?:,|and|&)\s*${ORG})*)` +
    String.raw`|\bex-(${ORG})`,
  "g",
);
const NOT_ORG = new Set([
  "The", "A", "An", "Our", "Their", "His", "Her", "India", "Bengaluru", "Bangalore", "Mumbai", "Delhi", "Computer",
  "Science", "Engineering", "Fortune", "Big", "Four", "Series", "Y", "YC", "Scale", "Home", "Company", "Co", "Co.",
  "Inc", "Ltd", "LLP",
]);

type Kind = "education" | "company" | "skill" | "sector";

function fact(kind: string, value: string, group: string, evidence: string, source: string): Fact {
  return { kind, value, group, evidence: evidence.slice(0, 300), source };
}

function employerPhrases(sent: string, exclude: Set<string>): Fact[] {
  if (!EMPLOYMENT_CUE.test(sent)) return [];
  const out: Fact[] = [];
  EMPLOYER_PHRASE.lastIndex = 0;
  for (const m of sent.matchAll(EMPLOYER_PHRASE)) {
    const chunk = m[1] ?? m[2] ?? "";
    for (let org of chunk.split(/\s*(?:,|\band\b|&)\s*/)) {
      org = org.replace(/^[ .]+|[ .]+$/g, "");
      if (org && !NOT_ORG.has(org.split(/\s+/)[0]) && !exclude.has(org.toLowerCase()) && org.length > 2 &&
        COLLEGES.find(org).length === 0) {
        out.push(fact("company", org, "other", sent, ""));
      }
    }
  }
  return out;
}

export function extractFacts(
  text: string,
  opts: { source: string; excludeCompanies?: string[]; requireEmploymentCue?: boolean; kinds?: Kind[] },
): Fact[] {
  const kinds = new Set<Kind>(opts.kinds ?? ["education", "company", "skill", "sector"]);
  const requireCue = opts.requireEmploymentCue ?? true;
  const exclude = new Set((opts.excludeCompanies ?? []).filter(Boolean).map((e) => e.toLowerCase()));
  const facts: Fact[] = [];
  const seen = new Set<string>();
  const push = (f: Fact) => {
    const key = `${f.kind}|${f.value}`;
    if (!seen.has(key)) {
      seen.add(key);
      facts.push(f);
    }
  };
  for (const sent of sentences(text)) {
    if (kinds.has("education")) {
      for (const h of COLLEGES.find(sent)) push(fact("education", h.canon, h.group, sent, opts.source));
    }
    if (kinds.has("company") && (!requireCue || EMPLOYMENT_CUE.test(sent))) {
      const noParens = sent.replace(/\([^)]*\)/g, "");
      for (const h of COMPANIES.find(noParens)) {
        if (!exclude.has(h.canon.toLowerCase())) push(fact("company", h.canon, h.group, sent, opts.source));
      }
      for (const f of employerPhrases(noParens, exclude)) {
        if (COMPANIES.find(f.value).length === 0) push({ ...f, source: opts.source });
      }
    }
    for (const h of SKILLS.find(sent)) {
      const kind: Kind = h.group === "sector" ? "sector" : "skill";
      if (kinds.has(kind)) push(fact(kind, h.canon, h.group, sent, opts.source));
    }
  }
  return facts;
}
