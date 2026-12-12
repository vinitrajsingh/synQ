import "server-only";
import type { Answers, Fact, Profile } from "./types";
import { extractFacts } from "./extract";
import { COLLEGES, COMPANIES, normalizeCity, SKILLS } from "./gazetteer";

/** Same logic as data-pipeline/synq_data/profile.py, so the user and founders share one vocabulary. */

const HEADINGS: Record<string, string> = {
  education: String.raw`education|academic|academics|qualifications?|scholastic`,
  experience: String.raw`(?:work |professional )?experience|employment|work history|internships?|career`,
  other: String.raw`projects?|skills|technical skills|achievements|certifications?|publications|extra.?curricular|` +
    String.raw`positions? of responsibility|activities|interests|awards|honou?rs|summary|objective|languages|hobbies|` +
    String.raw`volunteering|leadership|coursework|relevant coursework`,
};
const HEADING_RE = Object.fromEntries(
  Object.entries(HEADINGS).map(([k, rx]) => [k, new RegExp(String.raw`^(?:${rx})(?:\s+(?:and|&)?\s*\w+)?$`)]),
);

export function splitSections(text: string): Record<string, string> {
  const sections: Record<string, string[]> = { header: [] };
  let current = "header";
  for (const line of text.split(/\r?\n/)) {
    const s = line.trim();
    if (!s) continue;
    const low = s.toLowerCase().replace(/[^a-z ]/g, "").trim();
    if (s.length <= 40 && low && low.split(/\s+/).length <= 4) {
      const hit = Object.keys(HEADING_RE).find((k) => HEADING_RE[k].test(low));
      if (hit) {
        current = hit;
        sections[current] ??= [];
        continue;
      }
    }
    (sections[current] ??= []).push(s);
  }
  return Object.fromEntries(Object.entries(sections).map(([k, v]) => [k, v.join("\n")]));
}

/** Plain text from an uploaded CV. PDF via unpdf (pdf.js), DOCX via mammoth, otherwise UTF-8 text. */
export async function cvToText(file: File): Promise<string> {
  const buf = new Uint8Array(await file.arrayBuffer());
  const name = file.name.toLowerCase();
  if (name.endsWith(".pdf") || file.type === "application/pdf") {
    const { extractText, getDocumentProxy } = await import("unpdf");
    const pdf = await getDocumentProxy(buf);
    const { text } = await extractText(pdf, { mergePages: false });
    return (Array.isArray(text) ? text : [text]).join("\n");
  }
  if (name.endsWith(".docx")) {
    const mammoth = await import("mammoth");
    const { value } = await mammoth.extractRawText({ buffer: Buffer.from(buf) });
    return value;
  }
  return new TextDecoder("utf-8").decode(buf);
}

function unique(facts: Fact[], kind: string): Fact[] {
  const seen = new Set<string>();
  return facts.filter((f) => f.kind === kind && !seen.has(f.value) && seen.add(f.value));
}

export function buildProfile(cvText: string, answers: Answers, fullName: string, cvName = "your CV"): Profile {
  const text = cvText || "";
  const sec = splitSections(text);
  const eduText = sec.education || text;
  const expText = sec.experience;
  const facts: Fact[] = [];
  facts.push(...extractFacts(eduText, { source: cvName, kinds: ["education"] }));
  if (expText) {
    // inside an Experience section every employer counts
    facts.push(...extractFacts(expText, { source: cvName, requireEmploymentCue: false, kinds: ["company"] }));
  } else {
    facts.push(...extractFacts(text, { source: cvName, kinds: ["company"] }));
  }
  const interests = (answers.interests ?? []).filter(Boolean);
  facts.push(...extractFacts(`${text}\n${interests.join(" ")}\n${answers.about ?? ""}`,
    { source: cvName, kinds: ["skill", "sector"] }));

  const addManual = (values: string[] | undefined, kind: string, gaz: typeof COLLEGES | null) => {
    for (const v of values ?? []) {
      const val = v.trim();
      if (!val) continue;
      const hits = gaz ? gaz.find(val) : [];
      facts.push({
        kind,
        value: hits[0]?.canon ?? val,
        group: hits[0]?.group ?? "other",
        evidence: `You said: ${val}`,
        source: "your answers",
      });
    }
  };
  addManual(answers.colleges, "education", COLLEGES);
  addManual(answers.past_companies, "company", COMPANIES);
  addManual(answers.sectors, "sector", SKILLS);

  return {
    name: fullName,
    education: unique(facts, "education"),
    companies: unique(facts, "company"),
    skills: unique(facts, "skill"),
    sectors: unique(facts, "sector"),
    hometown: normalizeCity(answers.hometown),
    current_city: normalizeCity(answers.current_city),
    roles: (answers.roles ?? []).map((r) => r.toLowerCase()),
    team_size_pref: answers.team_size_pref ?? "any",
    interests,
    about: answers.about ?? "",
    links: [answers.linkedin, answers.website].filter((u): u is string => !!u && /^https?:\/\//i.test(u)),
    match_text: ([expText ?? "", sec.other ?? "", interests.join(" "), answers.about ?? ""].join(" ").slice(0, 8000)
      .trim()) || text.slice(0, 8000),
  };
}
