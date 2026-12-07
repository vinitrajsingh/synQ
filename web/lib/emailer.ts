import "server-only";
import type { Founder, Match, Profile, Reason } from "./types";

/**
 * Drafts a short first email from facts we can prove.
 * Grounding rule: every sentence about the founder comes from a ranked reason that carries evidence.
 * Nothing is invented. If nothing personal is shared, the email talks about the company instead.
 *
 * Safety rule (never email real founders): sendTest() only delivers to the signed-in user's own
 * address. The founder's address is shown in the subject so the user can see where it would go.
 */
const PERSONAL = new Set<Reason["type"]>(["college", "company", "hometown", "interest"]);

const firstName = (name: string) => name.replace(/^Dr\.?\s+/i, "").split(/\s+/)[0] || "there";
// "The best way to..." reads well mid-sentence as "the best way to...", but "India's first..." must keep its capital.
const lowerFirst = (s: string) => (/^(The|A|An|Our|We|Your)\b/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);
const after = (text: string, word: string) => text.slice(text.indexOf(word) + word.length).trim();

function hook(reasons: Reason[], company: string): { line: string; used: Reason[] } {
  const bits: string[] = [];
  const used: Reason[] = [];
  for (const r of reasons) {
    if (!PERSONAL.has(r.type) || bits.length === 2) continue;
    const t = r.text;
    if (r.type === "college" && t.startsWith("You both studied at")) bits.push(`we both studied at ${after(t, " at ")}`);
    else if (r.type === "college") bits.push(`we're both from the ${t.split(" ")[1]} family`);
    else if (r.type === "company" && t.startsWith("You both worked at")) bits.push(`we've both worked at ${after(t, " at ")}`);
    else if (r.type === "company") bits.push(`I've worked at ${company} before`);
    else if (r.type === "hometown") bits.push(`we're both from ${after(t, " from ")}`);
    else if (r.type === "interest") bits.push(`we're both into ${after(t, " into ")}`);
    else continue;
    used.push(r);
  }
  if (!bits.length) return { line: "", used };
  const joined = bits.length === 1 ? bits[0] : `${bits[0]}, and ${bits[1]}`;
  return { line: `I noticed ${joined}, so I wanted to write to you directly.`, used };
}

export type Draft = { subject: string; body: string; used: Reason[] };

export function draftEmail(profile: Profile, founder: Founder, match: Match | undefined): Draft {
  const company = founder.startup.name;
  const oneLiner = (founder.startup.one_liner ?? "").trim().replace(/\.$/, "");
  const reasons = match?.reasons ?? [];
  const { line, used } = hook(reasons, company);
  const fit = reasons.find((r) => r.type === "fit");
  if (fit) used.push(fit);

  const me = profile.name || "a student";
  const about = (profile.about ?? "").trim().replace(/\.$/, "");
  const skills = profile.skills.map((s) => s.value).slice(0, 3);
  const skillText = skills.length > 1 ? `${skills.slice(0, -1).join(", ")} and ${skills[skills.length - 1]}` : skills[0];

  const lines = [`Hi ${firstName(founder.name)},`, ""];
  if (line) lines.push(line, "");
  lines.push(`I've been following ${company}${oneLiner ? ` (${lowerFirst(oneLiner)})` : ""}, and it's the kind of ` +
    "problem I want to spend my time on.");
  lines.push("");
  let intro = `I'm ${me}${about ? `, ${lowerFirst(about)}` : ""}.`;
  if (skillText) intro += ` Most of my recent work is in ${skillText}.`;
  lines.push(intro, "");
  lines.push("Would you be open to a 15-minute call in the next week or two? I'd love to hear what the team needs " +
    "right now and where I could help. My CV is attached.");
  lines.push("", "Thanks,", me);

  const top = reasons.find((r) => PERSONAL.has(r.type));
  const role = (profile.roles[0] ?? "engineering").replace(/^\w/, (c) => c.toUpperCase());
  let subject = `${role} at ${company}?`;
  if (top?.type === "college" && top.text.startsWith("You both studied at")) subject = `From ${after(top.text, " at ")}, interested in ${company}`;
  else if (top?.type === "company" && top.text.startsWith("You both worked at")) subject = `Ex-${after(top.text, " at ")}, keen on ${company}`;
  return { subject, body: lines.join("\n"), used };
}

export function gmailComposeUrl(to: string, subject: string, body: string) {
  const p = new URLSearchParams({ view: "cm", fs: "1", to, su: subject, body });
  return `https://mail.google.com/mail/?${p.toString()}`;
}

export function smtpReady() {
  return Boolean(process.env.SMTP_USER && process.env.SMTP_PASSWORD);
}

/** Deliver to the user's own inbox only. */
export async function sendTest(opts: {
  toSelf: string;
  founderEmail: string;
  subject: string;
  body: string;
  attachment?: { filename: string; content: Buffer; contentType?: string } | null;
}) {
  const nodemailer = await import("nodemailer");
  const transport = nodemailer.createTransport({
    host: process.env.SMTP_HOST || "smtp.gmail.com",
    port: Number(process.env.SMTP_PORT || 587),
    secure: Number(process.env.SMTP_PORT || 587) === 465,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD },
  });
  await transport.sendMail({
    from: process.env.SMTP_FROM || process.env.SMTP_USER,
    to: opts.toSelf, // always the signed-in user, never the founder
    subject: `[TEST to ${opts.founderEmail || "no address"}] ${opts.subject}`,
    text: opts.body,
    attachments: opts.attachment ? [opts.attachment] : [],
  });
}
