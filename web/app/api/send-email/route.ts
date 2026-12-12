import { revalidatePath } from "next/cache";
import { getUser } from "@/lib/auth";
import { sendTestForFounder } from "@/lib/outreach";

/**
 * POST /api/send-email
 * Body: { founderId, to, subject, body }
 * Safe Test Mode only: delivers to the signed-in user's own inbox with their uploaded CV attached
 * (SMTP), or returns a Gmail compose link addressed to them when SMTP isn't configured.
 */
export async function POST(request: Request) {
  const user = await getUser();
  if (!user) return Response.json({ ok: false, error: "Please log in" }, { status: 401 });
  let p: { founderId?: string; to?: string; subject?: string; body?: string };
  try {
    p = await request.json();
  } catch {
    return Response.json({ ok: false, error: "Invalid JSON" }, { status: 400 });
  }
  if (!p.founderId) return Response.json({ ok: false, error: "founderId is required" }, { status: 400 });
  const res = await sendTestForFounder(user, p.founderId, {
    subject: String(p.subject ?? "").slice(0, 200), body: String(p.body ?? "").slice(0, 5000), to: String(p.to ?? "").slice(0, 200),
  });
  if (res.ok) revalidatePath("/", "layout");
  return Response.json(res, { status: res.ok ? 200 : 400 });
}
