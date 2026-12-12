import "server-only";

/**
 * Sending helpers. (Writing the email lives in coldmail.ts.)
 *
 * Safety rule (never email real founders): sendTest() only delivers to the signed-in user's own
 * address. The founder's address is shown in the subject so the user can see where it would go.
 */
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
