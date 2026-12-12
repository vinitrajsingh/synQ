import "server-only";
import { SKILLS } from "./gazetteer";
import { chatJson, llmConfigured } from "./llm";
import type { Founder, Match, Profile, Reason } from "./types";

/**
 * JD-aware cold email: Greeting, Sharp introduction, Impact proof (Google XYZ bullets), Quick ending.
 *
 * Grounding rule: bullets may only use projects, tools and numbers that appear in the candidate's CV.
 * Every number in the email must exist in the CV text, otherwise the bullet is rejected. If the AI is not
 * configured or its output fails validation, a deterministic writer builds the same structure from CV lines.
 */

export type ColdEmail = {
  subject: string;
  body: string;
  matchedKeywords: string[];
  jdKeywords: string[];
  engine: "ai" | "fallback";
  note?: string;
};

const MIN_WORDS = 110;
const MAX_WORDS = 150;
const PERSONAL = new Set<Reason["type"]>(["college", "company", "hometown", "interest"]);

// High-signal engineering phrases recruiters scan for; matched against the JD and the CV.
const RECRUITER_TERMS = [
  "distributed systems", "low-latency", "low latency", "scalability", "scalable", "microservices", "system design",
  "data pipelines", "data pipeline", "real-time", "end-to-end ownership", "ownership", "full-stack", "full stack",
  "APIs", "REST", "GraphQL", "LLM", "LLMs", "machine learning", "deep learning", "NLP", "computer vision",
  "observability", "reliability", "performance", "security", "cloud", "AWS", "GCP", "Azure", "Kubernetes", "Docker",
  "CI/CD", "testing", "payments", "fintech", "analytics", "product sense", "startup", "0 to 1", "growth",
];

/* ---------------------------------------------------------------- text helpers */
export function stripDashes(text: string): string {
  return text
    .replace(/[‐‑]/g, "-")                               // unicode hyphens -> plain hyphen
    .replace(/(\d)\s*[‒–—―−]\s*(\d)/g, "$1 to $2") // 2019–2021 -> 2019 to 2021
    .replace(/\s*[‒–—―−]\s*/g, ", ")       // clause dashes -> comma
    .replace(/ +- +/g, ", ")                                         // a spaced hyphen used as a dash
    .replace(/,\s*,/g, ",")
    .replace(/,\s*([.!?])/g, "$1");
}

const words = (text: string) => (text.match(/[A-Za-z0-9][\w'%./+-]*/g) ?? []).length;
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const firstName = (name: string) => name.replace(/^Dr\.?\s+/i, "").split(/\s+/)[0] || "there";

function numbersIn(text: string): string[] {
  return (text.match(/\d+(?:[.,]\d+)?/g) ?? []).map((n) => n.replace(/,/g, ""));
}

/** A number is grounded if the CV contains it (ignoring thousands separators). */
function grounded(bullet: string, cvText: string): boolean {
  const cv = new Set(numbersIn(cvText));
  return numbersIn(bullet).every((n) => cv.has(n));
}

const XYZ = /^Accomplished\s.+\sas measured by\s.+,\s*by\s.+\.$/i;

/* ---------------------------------------------------------------- JD understanding */
export function jdRoleTitle(jd: string): string | null {
  const labelled = jd.match(/(?:role|position|job title|title)\s*[:|-]\s*([^\n]{3,70})/i);
  if (labelled) return labelled[1].trim().replace(/[.,]$/, "");
  const first = jd.split(/\r?\n/).map((l) => l.trim()).find(Boolean);
  if (first && first.length <= 70 && /engineer|developer|intern|scientist|designer|manager|analyst|lead/i.test(first)) {
    return first.replace(/[.,]$/, "");
  }
  return null;
}

export function jdKeywords(jd: string): string[] {
  if (!jd.trim()) return [];
  const out: string[] = [];
  const add = (k: string) => { if (!out.some((x) => x.toLowerCase() === k.toLowerCase())) out.push(k); };
  for (const h of SKILLS.find(jd)) if (h.group !== "sector") add(h.canon);
  for (const t of RECRUITER_TERMS) if (new RegExp(`(^|[^A-Za-z])${escapeRe(t)}([^A-Za-z]|$)`, "i").test(jd)) add(t);
  return out.slice(0, 14);
}

function matched(keywords: string[], profile: Profile, cvText: string): string[] {
  const hay = `${cvText}\n${profile.skills.map((s) => s.value).join(" ")}`.toLowerCase();
  return keywords.filter((k) => hay.includes(k.toLowerCase()));
}

/* ---------------------------------------------------------------- CV evidence */
/** CV lines that describe work with an outcome, best first for this JD. */
export function impactLines(cvText: string, keywords: string[], limit = 6): string[] {
  const lines = cvText.split(/\r?\n|•|▪|●/).map((l) => l.replace(/\s+/g, " ").trim())
    .filter((l) => l.length >= 30 && l.length <= 240 && /[a-z]/.test(l));
  const scored = lines.map((l) => {
    let s = 0;
    if (/\d/.test(l)) s += 3;
    if (/%|\bx\b|\d+x\b|ms\b|users|requests|latency|accuracy|revenue|reduced|increased|improved|grew|saved|faster/i.test(l)) s += 2;
    if (/^(built|led|designed|developed|shipped|created|implemented|launched|optimi[sz]ed|reduced|improved|scaled|automated)\b/i.test(l)) s += 2;
    s += keywords.filter((k) => l.toLowerCase().includes(k.toLowerCase())).length;
    return { l, s };
  });
  return scored.filter((x) => x.s >= 3).sort((a, b) => b.s - a.s).slice(0, limit).map((x) => x.l);
}

/* ---------------------------------------------------------------- assembly + validation */
function assemble(p: { greeting: string; intro: string; bullets: string[]; ending: string; name: string; links: string[] }) {
  const sign = ["Best,", p.name, ...(p.links.length ? [p.links.join(" | ")] : [])].join("\n");
  return stripDashes([p.greeting, "", p.intro, "", ...p.bullets.map((b) => `• ${b}`), "", p.ending, "", sign].join("\n"));
}

function contentWords(body: string) {
  // everything above the sign-off counts towards the 110 to 150 word budget
  return words(body.split(/\n\nBest,\n/)[0]);
}

type Draft = { subject: string; greeting: string; intro: string; bullets: string[]; ending: string };

function validate(d: Draft, ctx: { first: string; cvText: string; company: string; shared: boolean }): string[] {
  const problems: string[] = [];
  if (!d.intro.toLowerCase().includes(ctx.company.toLowerCase())) problems.push(`the intro must name the company "${ctx.company}"`);
  if (!/^Hi\s/.test(d.greeting)) problems.push(`greeting must be "Hi ${ctx.first},"`);
  if (!d.intro || d.intro.split(/(?<=[.!?])\s/).length > 2) problems.push("intro must be 1 to 2 sentences");
  if (d.bullets.length < 2 || d.bullets.length > 3) problems.push("use 2 or 3 bullets");
  d.bullets.forEach((b, i) => {
    if (!XYZ.test(b)) problems.push(`bullet ${i + 1} must read "Accomplished X as measured by Y, by doing Z."`);
    if (!grounded(b, ctx.cvText)) problems.push(`bullet ${i + 1} uses a number that is not in the CV; only use numbers from the CV`);
    if (/\[[^\]]*\]/.test(b)) problems.push(`bullet ${i + 1} contains a placeholder`);
  });
  if (!grounded(d.intro, ctx.cvText)) problems.push("intro uses a number that is not in the CV");
  return problems;
}

/* ---------------------------------------------------------------- AI writer */
const SYSTEM = `You write short cold emails from a job candidate to a startup founder.
Return JSON only: {"subject": string, "greeting": string, "intro": string, "bullets": string[], "ending": string}.
Rules:
1. greeting: exactly "Hi <founder first name>,".
2. intro: 1 to 2 crisp sentences. Who the candidate is (degree or current role, from the CV) and why they are reaching
   out about this role at this company, naming the company. Weave in 2 to 4 of the JD keywords naturally. If SHARED
   is given, mention that one shared fact naturally (it is the reason this email stands out).
3. bullets: 2 or 3 items, each EXACTLY in the form "Accomplished X as measured by Y, by doing Z."
   X is the outcome, Y is the measure, Z is how. Example:
   "Accomplished a faster merchant dashboard as measured by a 30% cut in page load, by building React and TypeScript components."
   Do not repeat the number in both X and Y.
   Use ONLY projects, tools, employers and numbers that appear in the CV text. Never invent numbers, results,
   employers or projects. If the CV gives no number for an item, make Y a concrete non-numeric outcome that the CV
   supports (for example "shipping it to production"). Prefer items that match the JD.
4. ending: one short sentence asking for a quick chat and pointing to the attached CV.
5. The greeting, intro, bullets and ending together must be ${MIN_WORDS} to ${MAX_WORDS} words; aim for about 130.
   Short lines that read well on a phone.
6. Never use em dashes, en dashes or a hyphen as a dash. Use commas, periods or parentheses. No placeholders in brackets.
7. subject: under 9 words, specific, naming the role or company and one hook.`;

async function aiDraft(input: string, ctx: { first: string; cvText: string; company: string; shared: boolean }): Promise<Draft | { error: string }> {
  let feedback = "";
  for (let attempt = 0; attempt < 2; attempt++) {
    let raw: Record<string, unknown>;
    try {
      raw = await chatJson(SYSTEM, input + feedback, { temperature: attempt ? 0.2 : 0.5 });
    } catch (e) {
      return { error: e instanceof Error ? e.message : "AI request failed" };
    }
    const d: Draft = {
      subject: stripDashes(String(raw.subject ?? "")).trim(),
      greeting: `Hi ${ctx.first},`,
      intro: stripDashes(String(raw.intro ?? "")).trim(),
      bullets: (Array.isArray(raw.bullets) ? raw.bullets : []).map((b) => stripDashes(String(b)).trim().replace(/^[-•*]\s*/, ""))
        .filter(Boolean).slice(0, 3),
      ending: stripDashes(String(raw.ending ?? "")).trim(),
    };
    // keep only bullets that pass on their own; a retry is cheaper than shipping a bad claim
    const good = d.bullets.filter((b) => XYZ.test(b) && grounded(b, ctx.cvText) && !/\[[^\]]*\]/.test(b));
    const problems = validate({ ...d, bullets: good.length >= 2 ? good : d.bullets }, ctx);
    const total = words([d.greeting, d.intro, ...good, d.ending].join(" "));
    // strict on the first try; one retry may land a few words short rather than fall back to the plain writer
    const lo = attempt === 0 ? MIN_WORDS : MIN_WORDS - 8;
    if (total < lo || total > MAX_WORDS) problems.push(`the email is ${total} words; it must be ${MIN_WORDS} to ${MAX_WORDS} (aim for 130)`);
    if (!problems.length && good.length >= 2) return { ...d, bullets: good };
    feedback = `\n\nYour previous answer broke these rules, fix them: ${problems.join("; ")}.`;
  }
  return { error: "AI output did not pass the checks" };
}

/* ---------------------------------------------------------------- deterministic writer */
function fallbackDraft(a: {
  first: string; name: string; about: string; company: string; role: string | null; hook: string | null;
  keywords: string[]; lines: string[]; skills: string[];
}): Draft {
  const roleText = a.role ? `the ${a.role} role` : "engineering roles";
  const kw = a.keywords.slice(0, 3);
  let intro = `I'm ${a.name}${a.about ? `, ${a.about.replace(/\.$/, "")}` : ""}.`;
  intro += ` I'm reaching out about ${roleText} at ${a.company}${a.hook ? ` (${a.hook})` : ""}`;
  intro += kw.length ? `, because my work in ${kw.join(", ")} lines up with what you're building.` : ".";
  const bullets = a.lines.slice(0, 3).map((l) => l.replace(/\.$/, "") + ".");
  if (bullets.length < 2 && a.skills.length) {
    bullets.push(`Built products with ${a.skills.slice(0, 3).join(", ")}, from first commit to a working release.`);
  }
  return {
    subject: a.role ? `${a.role} at ${a.company}` : `${a.company}: ${a.name}`,
    greeting: `Hi ${a.first},`,
    intro,
    bullets,
    ending: "Would you be open to a quick 15-minute chat this week? My CV is attached.",
  };
}

/* ---------------------------------------------------------------- entry point */
export async function writeColdEmail(input: {
  profile: Profile; cvText: string; founder: Founder; match?: Match; jobDescription?: string;
}): Promise<ColdEmail> {
  const { profile, founder, match } = input;
  const cvText = input.cvText || profile.match_text || "";
  const jd = (input.jobDescription ?? "").trim().slice(0, 8000);
  const company = founder.startup.name;
  const first = firstName(founder.name);
  const keywords = jdKeywords(jd || `${founder.startup.one_liner ?? ""} ${founder.startup.description ?? ""}`);
  const matchedKeywords = matched(keywords, profile, cvText);
  const role = jd ? jdRoleTitle(jd) : null;
  const shared = (match?.reasons ?? []).filter((r) => PERSONAL.has(r.type)).map((r) => r.text);
  const hook = shared[0] ? shared[0].replace(/^You both /, "we both ").replace(/^You're both /, "we're both ")
    .replace(/^You have /, "I have ").replace(/^Fellow (\w+) alum \(.*\)$/, "a fellow $1 alum") : null;
  const links = (profile.links ?? []).filter(Boolean);
  const lines = impactLines(cvText, keywords);
  const ctx = { first, cvText, company, shared: shared.length > 0 };

  const sign = { name: profile.name || "Me", links };
  if (llmConfigured() && cvText.trim()) {
    const prompt = [
      `FOUNDER: ${founder.name}, ${founder.role} at ${company}.`,
      `COMPANY: ${company}. ${founder.startup.one_liner ?? ""} ${(founder.startup.description ?? "").slice(0, 600)}`,
      `ROLE: ${role ?? "not stated; write for the company's engineering needs"}`,
      `JOB DESCRIPTION:\n${jd || "(none given)"}`,
      `JD KEYWORDS: ${keywords.join(", ") || "(none)"}`,
      `KEYWORDS THE CANDIDATE ACTUALLY HAS: ${matchedKeywords.join(", ") || "(none)"}`,
      `SHARED: ${shared.join("; ") || "(none)"}`,
      `CANDIDATE: ${profile.name}. ${profile.about || ""}`,
      `CANDIDATE SKILLS: ${profile.skills.map((s) => s.value).join(", ")}`,
      `STRONGEST CV LINES:\n${lines.map((l) => `- ${l}`).join("\n") || "(none found)"}`,
      `CV TEXT:\n${cvText.slice(0, 3500)}`,
    ].join("\n\n");
    const d = await aiDraft(prompt, ctx);
    if (!("error" in d)) {
      return { subject: d.subject || `${role ?? "Engineering"} at ${company}`, body: assemble({ ...d, ...sign }),
        matchedKeywords, jdKeywords: keywords, engine: "ai" };
    }
    const fb = fallbackDraft({ first, name: sign.name, about: profile.about, company, role, hook, keywords: matchedKeywords,
      lines, skills: profile.skills.map((s) => s.value) });
    return { subject: stripDashes(fb.subject), body: assemble({ ...fb, ...sign }), matchedKeywords, jdKeywords: keywords,
      engine: "fallback", note: `${d.error}. Wrote it from your CV lines instead.` };
  }
  const fb = fallbackDraft({ first, name: sign.name, about: profile.about, company, role, hook, keywords: matchedKeywords,
    lines, skills: profile.skills.map((s) => s.value) });
  return {
    subject: stripDashes(fb.subject), body: assemble({ ...fb, ...sign }), matchedKeywords, jdKeywords: keywords,
    engine: "fallback",
    note: llmConfigured() ? "Upload your CV to get AI-written impact bullets." : "AI is not set up yet, so this was written from your CV lines.",
  };
}

export const COLD_EMAIL_LIMITS = { MIN_WORDS, MAX_WORDS, contentWords };
