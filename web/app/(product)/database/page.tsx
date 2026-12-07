import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { getFounders, getStartups } from "@/lib/data";
import { emailLabel } from "@/lib/types";
import { StartupTable } from "@/components/startup-table";
import { Kicker, PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Database" };

const SOURCES = [
  ["Startup websites", "Team, about, contact and privacy pages. robots.txt respected."],
  ["Public DNS", "DMARC and SOA records, where companies publish real inboxes."],
  ["Wikidata and press", "Open data and news coverage, each fact quoted with its link."],
  ["Hand research", "Founders read from public pages by a person, with sources kept."],
];

const LADDER = [
  ["Published", "95%", "On the startup's own site or DNS"],
  ["Verified", "90%", "Mailbox confirmed, not a catch-all domain"],
  ["Likely", "55 to 80%", "The company's own email format"],
  ["Best guess", "40 to 45%", "Most common format for the team size"],
];

export default async function DatabasePage() {
  await requireUser();
  const [startups, founders] = await Promise.all([getStartups(), getFounders()]);
  const labels = founders.map((f) => emailLabel(f.email));
  const withFacts = founders.filter((f) => f.facts.some((x) => x.kind === "education" || x.kind === "company")).length;
  const stats = [
    ["Startups", startups.length],
    ["With founders", startups.filter((s) => s.founders > 0).length],
    ["Founders", founders.length],
    ["Verified emails", labels.filter((l) => l === "verified").length],
    ["Likely emails", labels.filter((l) => l === "likely").length],
    ["With background facts", withFacts],
  ] as const;

  return (
    <>
      <PageHeader title="The database" sub="Our own database of Indian startups and founders, built from public sources only." />
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-[14px] border border-line bg-line sm:grid-cols-3 lg:grid-cols-6">
        {stats.map(([k, v]) => (
          <div key={k} className="bg-panel px-5 py-4">
            <p className="text-[12px] text-fg-3">{k}</p>
            <p className="mt-1 text-[26px] font-semibold tracking-[-0.04em]">{v}</p>
          </div>
        ))}
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <section className="card">
          <h2 className="border-b border-line px-5 py-3.5 text-[14px] font-semibold tracking-[-0.02em]">Where the data comes from</h2>
          <ul className="divide-y divide-line">
            {SOURCES.map(([t, d]) => (
              <li key={t} className="px-5 py-3"><p className="text-[13.5px] font-medium">{t}</p><p className="text-[12.5px] text-fg-3">{d}</p></li>
            ))}
          </ul>
        </section>
        <section className="card">
          <h2 className="border-b border-line px-5 py-3.5 text-[14px] font-semibold tracking-[-0.02em]">How sure we are about each email</h2>
          <ul className="divide-y divide-line">
            {LADDER.map(([t, s, d]) => (
              <li key={t} className="flex items-center justify-between gap-4 px-5 py-3">
                <span><span className="block text-[13.5px] font-medium">{t}</span><span className="text-[12.5px] text-fg-3">{d}</span></span>
                <Kicker>{s}</Kicker>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <h2 className="mb-3 mt-8 text-[16px] font-semibold tracking-[-0.025em]">All startups</h2>
      <StartupTable rows={startups.map((s) => ({
        id: s.id, name: s.name, website: s.website, oneLiner: s.one_liner ?? "", batch: s.batch ?? "", city: s.city ?? "",
        team: s.team_size, hiring: s.is_hiring, founders: s.founders, verified: s.verified, sector: s.industry || s.sectors[0] || "",
      }))} />
    </>
  );
}
