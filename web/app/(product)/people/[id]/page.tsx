import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getFounder, getFounders, getMatches, getOutreach } from "@/lib/data";
import { peopleRows } from "@/lib/views";
import { emailLabel, type Fact, type Reason } from "@/lib/types";
import { createDrafts } from "@/app/actions/app";
import { CopyButton } from "@/components/copy-button";
import { IconArrowLeft, IconExternal, IconLink, IconMail } from "@/components/icons";
import { Avatar, Badge, Button, EmailPill, Kicker, LinkButton, cx, domainOf, isCurated, quoteOf } from "@/components/ui";

export async function generateMetadata({ params }: PageProps<"/people/[id]">): Promise<Metadata> {
  const f = await getFounder(decodeURIComponent((await params).id));
  return { title: f ? `${f.name}, ${f.startup.name}` : "Founder" };
}

const PERSONAL = new Set<Reason["type"]>(["college", "company", "hometown", "interest"]);
const STATUS_TEXT: Record<string, string> = {
  published: "Published by the company", verified: "Mailbox confirmed", manual: "Added by hand",
  pattern: "Company format, not checked yet", guess: "Most common format at a startup this size", none: "Not found",
};

function Source({ url }: { url?: string | null }) {
  if (!url || !/^https?:\/\//.test(url)) return url ? <span className="font-mono text-[11px] text-fg-4">{url}</span> : null;
  return (
    <a href={url} target="_blank" rel="noopener noreferrer"
      className="inline-flex items-center gap-1 font-mono text-[11px] text-fg-3 hover:text-fg">
      <IconLink size={11} />{domainOf(url)}
    </a>
  );
}

function Evidence({ text }: { text?: string | null }) {
  const q = quoteOf(text);
  if (q) return <p className="mt-1 line-clamp-2 text-[12.5px] leading-relaxed text-fg-3">&ldquo;{q}&rdquo;</p>;
  if (isCurated(text)) return <p className="mt-1 text-[12px] text-fg-4">From hand research</p>;
  return null;
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="card">
      <h3 className="border-b border-line px-5 py-3.5 text-[14px] font-semibold tracking-[-0.02em]">{title}</h3>
      {children}
    </section>
  );
}

function FactList({ facts, empty }: { facts: Fact[]; empty: string }) {
  if (!facts.length) return <p className="px-5 py-4 text-[13px] text-fg-4">{empty}</p>;
  return (
    <ul className="divide-y divide-line">
      {facts.map((f) => (
        <li key={f.value} className="px-5 py-3.5">
          <p className="text-[14px] font-medium">{f.value}</p>
          <Evidence text={f.evidence} />
          <div className="mt-1"><Source url={f.source} /></div>
        </li>
      ))}
    </ul>
  );
}

export default async function FounderPage({ params }: PageProps<"/people/[id]">) {
  const user = await requireUser();
  const id = decodeURIComponent((await params).id);
  const [f, rows, m, outreach] = await Promise.all([getFounder(id), peopleRows(user.id), getMatches(user.id), getOutreach(user.id, id)]);
  if (!f) notFound();
  const match = m?.matches.find((x) => x.founder_id === id);
  const cofounders = (await getFounders()).filter((x) => x.startup_id === f.startup_id && x.id !== f.id);
  const shared = (match?.reasons ?? []).filter((r) => PERSONAL.has(r.type));
  const other = (match?.reasons ?? []).filter((r) => !PERSONAL.has(r.type));
  const e = f.email;
  const label = emailLabel(e);
  const facts = (k: string) => f.facts.filter((x) => x.kind === k);

  return (
    <div className="grid gap-6 lg:grid-cols-[300px_minmax(0,1fr)]">
      {/* ranked list */}
      <aside className="hidden lg:block">
        <div className="card sticky top-8 max-h-[calc(100dvh-4rem)] overflow-hidden">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <Link href="/people" className="inline-flex items-center gap-1.5 text-[13px] text-fg-2 hover:text-fg">
              <IconArrowLeft size={14} /> Table
            </Link>
            <span className="text-[12px] text-fg-3">{rows?.length ?? 0} ranked</span>
          </div>
          <ul className="max-h-[calc(100dvh-8rem)] overflow-y-auto">
            {(rows ?? []).map((r) => (
              <li key={r.id}>
                <Link href={`/people/${encodeURIComponent(r.id)}`} aria-current={r.id === id ? "page" : undefined}
                  className={cx("flex gap-3 border-b border-line px-4 py-3 transition-colors",
                    r.id === id ? "bg-hover" : "hover:bg-panel-2")}>
                  <span className="w-5 pt-0.5 font-mono text-[11.5px] text-fg-4">{r.rank}</span>
                  <Avatar name={r.name} size={28} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13.5px] font-medium">{r.name}</span>
                    <span className="block truncate text-[12px] text-fg-3">{r.startup}</span>
                    {r.shared.length > 0 && <span className="mt-0.5 block truncate text-[11.5px] text-accent-2">{r.connection}</span>}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </aside>

      {/* dossier */}
      <div className="min-w-0 space-y-4">
        <Link href="/people" className="inline-flex items-center gap-1.5 text-[13px] text-fg-2 hover:text-fg lg:hidden">
          <IconArrowLeft size={14} /> All people
        </Link>

        <section className="card p-6">
          <div className="flex flex-wrap items-start gap-4">
            <Avatar name={f.name} size={56} />
            <div className="min-w-0 flex-1">
              <h1 className="text-[24px] font-semibold leading-tight tracking-[-0.035em]">{f.name}</h1>
              <p className="mt-0.5 text-[14.5px] text-fg-2">{f.role} at {f.startup.name}</p>
              <p className="mt-0.5 text-[13px] text-fg-3">
                {[f.startup.city, f.startup.industry || f.startup.sectors[0], f.startup.team_size ? `${f.startup.team_size} people` : null]
                  .filter(Boolean).join(" · ")}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {match && <Kicker className="mr-1">Rank {match.rank}</Kicker>}
              {f.linkedin && (
                <LinkButton href={f.linkedin} target="_blank" rel="noopener noreferrer" variant="secondary" size="sm">
                  LinkedIn <IconExternal size={13} />
                </LinkButton>
              )}
              {outreach ? (
                <LinkButton href={`/messages?id=${encodeURIComponent(f.id)}`} variant="primary" size="sm">
                  <IconMail size={14} /> {outreach.status === "draft" ? "Open draft" : "View email"}
                </LinkButton>
              ) : (
                <form action={createDrafts.bind(null, [f.id])}>
                  <Button type="submit" variant="primary" size="sm"><IconMail size={14} /> Draft email</Button>
                </form>
              )}
            </div>
          </div>

          {shared.length > 0 ? (
            <div className="mt-6 space-y-2">
              {shared.map((r) => (
                <div key={r.text} className="rounded-xl border border-accent/25 bg-accent/[0.06] px-4 py-3">
                  <p className="flex items-center gap-2 text-[14.5px] font-medium">
                    <span className="h-1.5 w-1.5 rounded-full bg-accent" />{r.text}
                  </p>
                  <Evidence text={r.evidence} />
                  {r.source && <div className="mt-1"><Source url={r.source} /></div>}
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-6 rounded-xl border border-line bg-panel-2 px-4 py-3 text-[13.5px] text-fg-3">
              Nothing personal in common yet. They&apos;re on your list because of what their startup builds.
            </p>
          )}
          {other.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-1.5">
              {other.map((r) => <Badge key={r.text}>{r.text}</Badge>)}
            </div>
          )}
        </section>

        <div className="grid gap-4 xl:grid-cols-2">
          <Section title="Email">
            <div className="space-y-4 px-5 py-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="font-mono text-[14px]">{e?.email ?? "Not found"}</span>
                <div className="flex items-center gap-3">
                  <EmailPill label={label} />
                  {e?.email && <CopyButton text={e.email} />}
                </div>
              </div>
              <dl className="space-y-2 text-[13px]">
                <div className="flex justify-between gap-4"><dt className="text-fg-3">How we know</dt><dd className="text-right">{STATUS_TEXT[e?.status ?? "none"] ?? e?.status}</dd></div>
                <div className="flex justify-between gap-4"><dt className="text-fg-3">Confidence</dt><dd className="font-mono">{Math.round((e?.confidence ?? 0) * 100)}%</dd></div>
                {e?.mx_provider && <div className="flex justify-between gap-4"><dt className="text-fg-3">Mail provider</dt><dd>{e.mx_provider}</dd></div>}
                {e?.catch_all && <div className="flex justify-between gap-4"><dt className="text-fg-3">Note</dt><dd className="text-right text-warn">Accepts any address, so it can&apos;t be confirmed</dd></div>}
              </dl>
              {!!e?.alternatives?.length && label !== "verified" && (
                <div>
                  <p className="mb-1.5 text-[12px] text-fg-3">Other likely addresses</p>
                  <div className="flex flex-wrap gap-1.5">
                    {e.alternatives.slice(0, 3).map((a) => <span key={a} className="rounded-md bg-panel-2 px-2 py-1 font-mono text-[12px] text-fg-2">{a}</span>)}
                  </div>
                </div>
              )}
              {e?.fallback && (
                <p className="rounded-lg border border-line bg-panel-2 px-3 py-2 text-[12.5px] text-fg-2">
                  Team inbox the founders read: <span className="font-mono text-fg">{e.fallback.email}</span>
                </p>
              )}
            </div>
          </Section>

          <Section title={f.startup.name}>
            <div className="space-y-3 px-5 py-4">
              {f.startup.one_liner && <p className="text-[14px] text-fg">{f.startup.one_liner}</p>}
              {f.startup.description && <p className="line-clamp-4 text-[13px] leading-relaxed text-fg-3">{f.startup.description}</p>}
              <div className="flex flex-wrap gap-1.5">
                {f.startup.batch && <Badge>YC {f.startup.batch}</Badge>}
                {f.startup.is_hiring && <Badge tone="ok">Hiring now</Badge>}
                {f.startup.sectors.map((s) => <Badge key={s}>{s}</Badge>)}
              </div>
              {f.startup.website && (
                <a href={f.startup.website} target="_blank" rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-[13px] text-fg-2 hover:text-fg">
                  {domainOf(f.startup.website)} <IconExternal size={12} />
                </a>
              )}
            </div>
          </Section>

          <Section title="Experience"><FactList facts={facts("company")} empty="No past employers found in public sources." /></Section>
          <Section title="Education"><FactList facts={facts("education")} empty="No education found in public sources." /></Section>
        </div>

        {(facts("interest").length > 0 || cofounders.length > 0) && (
          <div className="grid gap-4 xl:grid-cols-2">
            {facts("interest").length > 0 && (
              <Section title="Interests">
                <div className="flex flex-wrap gap-1.5 px-5 py-4">{facts("interest").map((x) => <Badge key={x.value}>{x.value}</Badge>)}</div>
              </Section>
            )}
            {cofounders.length > 0 && (
              <Section title="Co-founders">
                <ul className="divide-y divide-line">
                  {cofounders.map((c) => (
                    <li key={c.id}>
                      <Link href={`/people/${encodeURIComponent(c.id)}`} className="flex items-center gap-3 px-5 py-3 hover:bg-panel-2">
                        <Avatar name={c.name} size={28} />
                        <span className="min-w-0 flex-1">
                          <span className="block text-[13.5px] font-medium">{c.name}</span>
                          <span className="block truncate text-[12px] text-fg-3">{c.role}</span>
                        </span>
                        <EmailPill label={emailLabel(c.email)} />
                      </Link>
                    </li>
                  ))}
                </ul>
              </Section>
            )}
          </div>
        )}

        <Section title="Sources">
          <ul className="flex flex-wrap gap-x-5 gap-y-2 px-5 py-4">
            {f.sources.map((s) => <li key={s}><Source url={s} /></li>)}
          </ul>
        </Section>
      </div>
    </div>
  );
}
