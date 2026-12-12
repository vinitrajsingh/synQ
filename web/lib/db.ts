import "server-only";
import { createHash } from "node:crypto";
import seed from "@/data/seed.json";

// Changes whenever the pipeline exports new data, so the database re-syncs founders and startups.
const SEED_VERSION = createHash("sha1").update(JSON.stringify(seed)).digest("hex");

/**
 * One query function for the whole app.
 * - Production / Vercel: Neon Postgres over HTTP (set DATABASE_URL).
 * - Local without DATABASE_URL: PGlite, an embedded Postgres stored in .pglite/ (same SQL, no setup).
 */
type Row = Record<string, unknown>;
type QueryFn = (text: string, params?: unknown[]) => Promise<Row[]>;

const SCHEMA = `
create table if not exists users (
  id uuid primary key default gen_random_uuid(),
  email text unique not null,
  password_hash text not null,
  full_name text not null,
  created_at timestamptz not null default now()
);
create table if not exists profiles (
  user_id uuid primary key references users(id) on delete cascade,
  answers jsonb not null default '{}'::jsonb,
  profile jsonb,
  cv_name text,
  cv_mime text,
  cv_file bytea,
  updated_at timestamptz not null default now()
);
create table if not exists startups (
  id text primary key,
  name text not null,
  website text,
  domain text,
  one_liner text,
  description text,
  industry text,
  tags jsonb not null default '[]'::jsonb,
  batch text,
  team_size int,
  is_hiring boolean not null default false,
  city text,
  sectors jsonb not null default '[]'::jsonb
);
create table if not exists founders (
  id text primary key,
  startup_id text not null references startups(id) on delete cascade,
  name text not null,
  role text,
  bio text,
  linkedin text,
  sources jsonb not null default '[]'::jsonb,
  facts jsonb not null default '[]'::jsonb,
  confidence real,
  verified boolean not null default false,
  email jsonb not null default '{}'::jsonb
);
create table if not exists outreach (
  user_id uuid not null references users(id) on delete cascade,
  founder_id text not null references founders(id) on delete cascade,
  status text not null,
  subject text not null default '',
  body text not null default '',
  to_email text not null default '',
  next_step text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  sent_at timestamptz,
  follow_up_at timestamptz,
  primary key (user_id, founder_id)
);
create table if not exists meta (key text primary key, value text not null);
alter table outreach add column if not exists jd text not null default '';
create index if not exists founders_startup_idx on founders(startup_id);
create index if not exists outreach_user_idx on outreach(user_id, status);
`;

let queryFn: Promise<QueryFn> | null = null;
let ready: Promise<void> | null = null;

async function connect(): Promise<QueryFn> {
  const url = process.env.DATABASE_URL;
  if (url) {
    const { neon } = await import("@neondatabase/serverless");
    const sql = neon(url);
    return async (text, params = []) => (await sql.query(text, params)) as Row[];
  }
  if (process.env.VERCEL) {
    // Serverless file systems are read-only, so the embedded fallback can't run there.
    throw new Error("DATABASE_URL is not set. Add your Neon connection string in the Vercel project settings.");
  }
  const { PGlite } = await import("@electric-sql/pglite");
  const g = globalThis as unknown as { __pglite?: InstanceType<typeof PGlite> };
  g.__pglite ??= new PGlite(process.env.PGLITE_DIR || ".pglite");
  const db = g.__pglite;
  return async (text, params = []) => (await db.query<Row>(text, params)).rows;
}

async function migrateAndSeed(q: QueryFn) {
  for (const stmt of SCHEMA.split(";").map((s) => s.trim()).filter(Boolean)) {
    await q(stmt);
  }
  const current = (await q("select value from meta where key = 'seed_version'")) as { value: string }[];
  if (current[0]?.value === SEED_VERSION) return;
  await bulkUpsert(q, "startups",
    ["id", "name", "website", "domain", "one_liner", "description", "industry", "tags", "batch", "team_size",
      "is_hiring", "city", "sectors"],
    seed.startups.map((s) => [s.id, s.name, s.website, s.domain, s.one_liner, s.description, s.industry,
      JSON.stringify(s.tags ?? []), s.batch, s.team_size, !!s.is_hiring, s.city, JSON.stringify(s.sectors ?? [])]));
  await bulkUpsert(q, "founders",
    ["id", "startup_id", "name", "role", "bio", "linkedin", "sources", "facts", "confidence", "verified", "email"],
    seed.founders.map((f) => [f.id, f.startup_id, f.name, f.role, f.bio, f.linkedin, JSON.stringify(f.sources ?? []),
      JSON.stringify(f.facts ?? []), f.confidence, !!f.verified, JSON.stringify(f.email ?? {})]));
  // founders removed in review (testimonials, placeholders) disappear from the app too
  await q("delete from founders where not (id = any($1::text[]))", [seed.founders.map((f) => f.id)]);
  await q(`insert into meta (key, value) values ('seed_version', $1)
           on conflict (key) do update set value = excluded.value`, [SEED_VERSION]);
}

/** Insert or update many rows in a few statements (one HTTP round trip each on Neon). */
async function bulkUpsert(q: QueryFn, table: string, cols: string[], rows: unknown[][], chunk = 100) {
  const updates = cols.filter((c) => c !== "id").map((c) => `${c} = excluded.${c}`).join(", ");
  for (let i = 0; i < rows.length; i += chunk) {
    const part = rows.slice(i, i + chunk);
    const values = part
      .map((_, r) => `(${cols.map((__, c) => `$${r * cols.length + c + 1}`).join(",")})`)
      .join(",");
    await q(`insert into ${table} (${cols.join(",")}) values ${values} on conflict (id) do update set ${updates}`, part.flat());
  }
}

/** Run a parameterised query. The schema is created and the founder data loaded on first use. */
export async function query<T = Row>(text: string, params: unknown[] = []): Promise<T[]> {
  queryFn ??= connect();
  const q = await queryFn;
  ready ??= migrateAndSeed(q).catch((err) => {
    ready = null;
    throw err;
  });
  await ready;
  return (await q(text, params)) as T[];
}
