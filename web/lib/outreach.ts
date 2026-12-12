import "server-only";
import type { User } from "./auth";
import { writeColdEmail, type ColdEmail } from "./coldmail";
import { getCv, getCvMeta, getFounder, getMatches, getProfile, markContacted, upsertDraft } from "./data";
import { gmailComposeUrl, sendTest, smtpReady } from "./emailer";

/* Shared by the API routes (/api/generate-email, /api/send-email) and the Server Actions. */

export class OutreachError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

/** Write a JD-aware cold email for one founder and save it as the user's draft. */
export async function generateForFounder(user: User, founderId: string, jobDescription = ""): Promise<ColdEmail> {
  const founder = await getFounder(founderId);
  if (!founder) throw new OutreachError("Founder not found", 404);
  const m = await getMatches(user.id);
  if (!m) throw new OutreachError("Add your background first", 409);
  const row = await getProfile(user.id);
  const email = await writeColdEmail({
    profile: m.profile,
    cvText: row?.profile?.cv_text ?? "",
    founder,
    match: m.matches.find((x) => x.founder_id === founderId),
    jobDescription,
  });
  await upsertDraft(user.id, founderId, {
    subject: email.subject, body: email.body, to: founder.email?.email ?? "", jd: jobDescription.slice(0, 8000),
  });
  return email;
}

export type SendResult =
  | { ok: true; mode: "smtp" | "gmail"; testMode: true; to: string; url?: string; attachment: string | null }
  | { ok: false; error: string };

/**
 * Safe Test Mode is the only mode: the email goes to the signed-in user's own inbox, with their CV attached.
 * Founders are never emailed from synQ.
 */
export async function sendTestForFounder(
  user: User, founderId: string, d: { subject: string; body: string; to: string },
): Promise<SendResult> {
  const founder = await getFounder(founderId);
  if (!founder) return { ok: false, error: "Founder not found" };
  const subject = d.subject.trim();
  const body = d.body.trim();
  if (!subject || !body) return { ok: false, error: "Subject and message can't be empty." };
  const founderEmail = d.to.trim() || founder.email?.email || "";
  const meta = await getCvMeta(user.id);
  let result: SendResult;
  if (smtpReady()) {
    try {
      await sendTest({ toSelf: user.email, founderEmail, subject, body, attachment: await getCv(user.id) });
      result = { ok: true, mode: "smtp", testMode: true, to: user.email, attachment: meta?.name ?? null };
    } catch {
      return { ok: false, error: "The test email couldn't be sent. Check the SMTP settings." };
    }
  } else {
    // Gmail compose links can't carry files, so the CV has to be attached by hand in this mode.
    result = { ok: true, mode: "gmail", testMode: true, to: user.email, attachment: null,
      url: gmailComposeUrl(user.email, `[TEST to ${founderEmail || "no address"}] ${subject}`, body) };
  }
  await markContacted(user.id, founderId, { subject, body, to: founderEmail });
  return result;
}
