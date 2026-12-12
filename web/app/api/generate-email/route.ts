import { getUser } from "@/lib/auth";
import { generateForFounder, OutreachError } from "@/lib/outreach";

/**
 * POST /api/generate-email
 * Body: { founderProfile: { id } | founderId, jobDescription?: string, resumeData?: unknown }
 * The resume is always read from the signed-in user's saved profile and CV (never trusted from the client), so
 * resumeData is accepted for compatibility and ignored.
 * Returns: { subject, body, matchedKeywords, jdKeywords, engine, note? }
 */
export async function POST(request: Request) {
  const user = await getUser();
  if (!user) return Response.json({ error: "Please log in" }, { status: 401 });
  let payload: { founderId?: string; founderProfile?: { id?: string }; jobDescription?: string };
  try {
    payload = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const founderId = payload.founderProfile?.id ?? payload.founderId ?? "";
  if (!founderId) return Response.json({ error: "founderProfile.id is required" }, { status: 400 });
  try {
    const email = await generateForFounder(user, founderId, String(payload.jobDescription ?? ""));
    return Response.json(email);
  } catch (e) {
    const status = e instanceof OutreachError ? e.status : 500;
    return Response.json({ error: e instanceof Error ? e.message : "Couldn't write the email" }, { status });
  }
}
