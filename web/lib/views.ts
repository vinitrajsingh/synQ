import "server-only";
import type { PersonRow } from "@/components/people-table";
import { getFounders, getMatches, listOutreach } from "./data";
import { emailLabel, type Outreach } from "./types";

/** Contacted outreach whose follow-up date has passed. */
export function dueFollowUps(items: Outreach[], now = Date.now()): Outreach[] {
  return items.filter((o) => o.status === "contacted" && !!o.follow_up_at && new Date(o.follow_up_at).getTime() <= now);
}

export function isOverdue(iso: string | null, now = Date.now()) {
  return !!iso && new Date(iso).getTime() < now;
}

const PERSONAL = new Set(["college", "company", "hometown", "interest"]);

/** Rows for the People views, in rank order. Null when the user hasn't added a background yet. */
export async function peopleRows(userId: string): Promise<PersonRow[] | null> {
  const m = await getMatches(userId);
  if (!m) return null;
  const byId = new Map((await getFounders()).map((f) => [f.id, f]));
  const status = new Map((await listOutreach(userId)).map((o) => [o.founder_id, o.status]));
  return m.matches.flatMap((x) => {
    const f = byId.get(x.founder_id);
    if (!f) return [];
    return [{
      id: f.id, rank: x.rank, score: x.score, name: f.name, role: f.role, startup: f.startup.name,
      sector: f.startup.industry || f.startup.sectors[0] || "", city: f.startup.city ?? "",
      college: f.facts.find((y) => y.kind === "education")?.value ?? "",
      connection: x.connection, shared: x.reasons.filter((r) => PERSONAL.has(r.type)).map((r) => r.type),
      email: emailLabel(f.email), hiring: f.startup.is_hiring, outreach: status.get(f.id) ?? null,
    }];
  });
}
