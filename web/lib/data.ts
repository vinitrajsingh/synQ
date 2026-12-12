import "server-only";
import { query } from "./db";
import { rank } from "./rank";
import type { Answers, EmailRecord, Fact, Founder, Match, Outreach, OutreachStatus, Profile, Startup } from "./types";
import { emailLabel } from "./types";

/* Data access layer: every function that touches a user's data takes the user id from requireUser(). */

type FounderRow = {
  id: string; startup_id: string; name: string; role: string | null; bio: string | null; linkedin: string | null;
  sources: string[]; facts: Fact[]; confidence: number | null; verified: boolean; email: EmailRecord;
  s_name: string; website: string | null; domain: string | null; one_liner: string | null; description: string | null;
  industry: string | null; tags: string[]; batch: string | null; team_size: number | null; is_hiring: boolean;
  city: string | null; sectors: string[];
};

// Founder data only changes when the pipeline is re-exported, so keep it in memory per server instance.
let foundersCache: { at: number; list: Founder[] } | null = null;

export async function getFounders(): Promise<Founder[]> {
  if (foundersCache && Date.now() - foundersCache.at < 10 * 60_000) return foundersCache.list;
  const rows = await query<FounderRow>(
    `select f.*, s.name as s_name, s.website, s.domain, s.one_liner, s.description, s.industry, s.tags, s.batch,
            s.team_size, s.is_hiring, s.city, s.sectors
       from founders f join startups s on s.id = f.startup_id`,
  );
  const list = rows.map((r): Founder => ({
    id: r.id, startup_id: r.startup_id, name: r.name, role: r.role || "Founder", bio: r.bio || "",
    linkedin: r.linkedin, sources: r.sources ?? [], facts: r.facts ?? [], confidence: r.confidence ?? 0.5,
    verified: r.verified, email: r.email ?? ({} as EmailRecord),
    startup: {
      id: r.startup_id, name: r.s_name, website: r.website || "", domain: r.domain || "", one_liner: r.one_liner,
      description: r.description, industry: r.industry, tags: r.tags ?? [], batch: r.batch, team_size: r.team_size,
      is_hiring: r.is_hiring, city: r.city, sectors: r.sectors ?? [],
    },
  }));
  foundersCache = { at: Date.now(), list };
  return list;
}

export async function getFounder(id: string) {
  return (await getFounders()).find((f) => f.id === id) ?? null;
}

export async function getStartups(): Promise<(Startup & { founders: number; verified: number })[]> {
  const rows = await query<Startup>("select * from startups order by name");
  const founders = await getFounders();
  return rows.map((s) => {
    const fs = founders.filter((f) => f.startup_id === s.id);
    return { ...s, founders: fs.length, verified: fs.filter((f) => emailLabel(f.email) === "verified").length };
  }).sort((a, b) => b.founders - a.founders || b.verified - a.verified || a.name.localeCompare(b.name));
}

// ---------------------------------------------------------------- profile
export type ProfileRow = {
  answers: Answers; profile: Profile | null; cv_name: string | null; updated_at: string;
};

export async function getProfile(userId: string): Promise<ProfileRow | null> {
  const rows = await query<ProfileRow>(
    "select answers, profile, cv_name, updated_at from profiles where user_id = $1", [userId]);
  return rows[0] ?? null;
}

export async function saveProfile(userId: string, data: {
  answers: Answers; profile: Profile; cv?: { name: string; mime: string; bytes: Buffer } | null;
}) {
  if (data.cv) {
    await query(
      `insert into profiles (user_id, answers, profile, cv_name, cv_mime, cv_file, updated_at)
       values ($1, $2, $3, $4, $5, $6, now())
       on conflict (user_id) do update set answers = $2, profile = $3, cv_name = $4, cv_mime = $5, cv_file = $6,
         updated_at = now()`,
      [userId, JSON.stringify(data.answers), JSON.stringify(data.profile), data.cv.name, data.cv.mime, data.cv.bytes],
    );
  } else {
    await query(
      `insert into profiles (user_id, answers, profile, updated_at) values ($1, $2, $3, now())
       on conflict (user_id) do update set answers = $2, profile = $3, updated_at = now()`,
      [userId, JSON.stringify(data.answers), JSON.stringify(data.profile)],
    );
  }
  matchCache.delete(userId);
}

export async function getCv(userId: string): Promise<{ filename: string; content: Buffer; contentType: string } | null> {
  const rows = await query<{ cv_name: string | null; cv_mime: string | null; cv_file: Uint8Array | null }>(
    "select cv_name, cv_mime, cv_file from profiles where user_id = $1", [userId]);
  const r = rows[0];
  if (!r?.cv_file || !r.cv_name) return null;
  const content = typeof r.cv_file === "string"
    ? Buffer.from((r.cv_file as string).replace(/^\\x/, ""), "hex") // Neon returns bytea as \x hex text
    : Buffer.from(r.cv_file);
  return { filename: r.cv_name, content, contentType: r.cv_mime || "application/octet-stream" };
}

// ---------------------------------------------------------------- matches
const matchCache = new Map<string, { stamp: string; matches: Match[] }>();

/** Ranked matches for this user, recomputed only when their profile changes. */
export async function getMatches(userId: string): Promise<{ profile: Profile; matches: Match[] } | null> {
  const row = await getProfile(userId);
  if (!row?.profile) return null;
  const stamp = String(row.updated_at);
  const hit = matchCache.get(userId);
  if (hit && hit.stamp === stamp) return { profile: row.profile, matches: hit.matches };
  const matches = rank(row.profile, await getFounders());
  matchCache.set(userId, { stamp, matches });
  return { profile: row.profile, matches };
}

// ---------------------------------------------------------------- outreach
// ISO 8601 in UTC, so Date parsing behaves the same in every browser and on the server
const iso = (col: string) => `to_char(${col} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as ${col}`;
const OUTREACH_COLS = `founder_id, status, subject, body, to_email, next_step, jd, ${iso("created_at")}, ${iso("updated_at")},
  ${iso("sent_at")}, ${iso("follow_up_at")}`;

export async function listOutreach(userId: string): Promise<Outreach[]> {
  return query<Outreach>(`select ${OUTREACH_COLS} from outreach where user_id = $1 order by updated_at desc`, [userId]);
}

export async function getOutreach(userId: string, founderId: string): Promise<Outreach | null> {
  const rows = await query<Outreach>(`select ${OUTREACH_COLS} from outreach where user_id = $1 and founder_id = $2`,
    [userId, founderId]);
  return rows[0] ?? null;
}

export async function upsertDraft(userId: string, founderId: string,
  d: { subject: string; body: string; to: string; jd?: string }) {
  await query(
    `insert into outreach (user_id, founder_id, status, subject, body, to_email, jd)
     values ($1, $2, 'draft', $3, $4, $5, coalesce($6, ''))
     on conflict (user_id, founder_id) do update set subject = $3, body = $4, to_email = $5,
       jd = coalesce($6, outreach.jd), updated_at = now()`,
    [userId, founderId, d.subject, d.body, d.to, d.jd ?? null],
  );
}

/** File name and size of the uploaded CV, for the attachment chip. */
export async function getCvMeta(userId: string): Promise<{ name: string; size: number } | null> {
  const rows = await query<{ cv_name: string | null; size: number | null }>(
    "select cv_name, octet_length(cv_file)::int as size from profiles where user_id = $1", [userId]);
  const r = rows[0];
  return r?.cv_name && r.size ? { name: r.cv_name, size: r.size } : null;
}

export async function markContacted(userId: string, founderId: string, d: { subject: string; body: string; to: string }) {
  await query(
    `insert into outreach (user_id, founder_id, status, subject, body, to_email, sent_at, follow_up_at)
     values ($1, $2, 'contacted', $3, $4, $5, now(), now() + interval '5 days')
     on conflict (user_id, founder_id) do update set status = 'contacted', subject = $3, body = $4, to_email = $5,
       sent_at = coalesce(outreach.sent_at, now()), follow_up_at = coalesce(outreach.follow_up_at, now() + interval '5 days'),
       updated_at = now()`,
    [userId, founderId, d.subject, d.body, d.to],
  );
}

export const STATUSES: OutreachStatus[] = ["draft", "contacted", "replied", "meeting", "completed"];

export async function setStatus(userId: string, founderId: string, status: OutreachStatus) {
  if (!STATUSES.includes(status)) throw new Error("Unknown status");
  await query(
    `update outreach set status = $3, updated_at = now(),
       follow_up_at = case when $3 in ('replied','meeting','completed') then null else follow_up_at end
     where user_id = $1 and founder_id = $2`,
    [userId, founderId, status],
  );
}

export async function setNextStep(userId: string, founderId: string, nextStep: string, dueAt: string | null) {
  await query(
    `update outreach set next_step = $3, follow_up_at = $4::timestamptz, updated_at = now()
     where user_id = $1 and founder_id = $2`,
    [userId, founderId, nextStep.slice(0, 200), dueAt],
  );
}

export async function deleteOutreach(userId: string, founderId: string) {
  await query("delete from outreach where user_id = $1 and founder_id = $2", [userId, founderId]);
}
