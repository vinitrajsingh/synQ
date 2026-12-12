import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { getCvMeta, getFounders, getMatches, getProfile, listOutreach } from "@/lib/data";
import { smtpReady } from "@/lib/emailer";
import { llmConfigured } from "@/lib/llm";
import { emailLabel, type Outreach } from "@/lib/types";
import { dueFollowUps } from "@/lib/views";
import { draftTopMatches } from "@/app/actions/app";
import { DraftEditor } from "@/components/draft-editor";
import { IconClock, IconLink, IconMail } from "@/components/icons";
import { Avatar, Badge, Button, EmailPill, EmptyState, LinkButton, PageHeader, cx, domainOf, isCurated, quoteOf, shortDate, timeAgo } from "@/components/ui";

export const metadata: Metadata = { title: "Messages" };

const STATUS: Record<string, string> = {
  contacted: "Contacted", replied: "Replied", meeting: "Meeting set", completed: "Completed",
};

export default async function MessagesPage({ searchParams }: PageProps<"/messages">) {
  const user = await requireUser();
  const sp = await searchParams;
  const view = sp.view === "outbox" || sp.view === "followups" ? "outbox" : "drafts";
  const [items, founders, profileRow, m, cv] = await Promise.all([
    listOutreach(user.id), getFounders(), getProfile(user.id), getMatches(user.id), getCvMeta(user.id),
  ]);
  const byId = new Map(founders.map((f) => [f.id, f]));
  const drafts = items.filter((o) => o.status === "draft");
  const sent = items.filter((o) => o.status !== "draft");
  const due = dueFollowUps(sent);
  const requested = typeof sp.id === "string" ? sp.id : null;
  const selected: Outreach | undefined =
    items.find((o) => o.founder_id === requested) ?? (view === "drafts" ? drafts[0] : sent[0]);
  const tab = selected && requested ? (selected.status === "draft" ? "drafts" : "outbox") : view;
  const list = tab === "drafts" ? drafts : sent;

  if (!profileRow?.profile) {
    return (
      <>
        <PageHeader title="Messages" />
        <EmptyState title="Add your background first" body="Drafts are written from what you share with each founder."
          action={<LinkButton href="/background" variant="primary">Add your background</LinkButton>} />
      </>
    );
  }

  const f = selected ? byId.get(selected.founder_id) : undefined;
  const match = f ? m?.matches.find((x) => x.founder_id === f.id) : undefined;
  const used = (match?.reasons ?? []).filter((r) => ["college", "company", "hometown", "interest", "fit"].includes(r.type));

  return (
    <>
      <PageHeader
        title="Messages"
        sub={drafts.length ? `${drafts.length} draft${drafts.length > 1 ? "s" : ""} ready to review.` : "Nothing waiting for review."}
        actions={
          <form action={draftTopMatches.bind(null, 5)}>
            <Button type="submit" variant="primary" size="sm"><IconMail size={14} /> Draft today&apos;s 5</Button>
          </form>
        }
      />

      {!items.length ? (
        <EmptyState title="No drafts yet"
          body="Pick people on the People page, or let us draft your five best matches. Nothing is sent until you choose."
          action={<form action={draftTopMatches.bind(null, 5)}><Button type="submit" variant="primary">Draft my top 5</Button></form>} />
      ) : (
        <div className="grid gap-5 xl:grid-cols-[300px_minmax(0,1fr)_300px] lg:grid-cols-[280px_minmax(0,1fr)]">
          {/* list */}
          <aside className="card h-fit overflow-hidden">
            <div className="flex border-b border-line p-1.5">
              {(["drafts", "outbox"] as const).map((t) => (
                <Link key={t} href={`/messages?view=${t}`}
                  className={cx("flex-1 rounded-lg py-1.5 text-center text-[13px] transition-colors",
                    tab === t ? "bg-hover text-fg" : "text-fg-3 hover:text-fg")}>
                  {t === "drafts" ? `Drafts ${drafts.length}` : `Outbox ${sent.length}`}
                </Link>
              ))}
            </div>
            {tab === "outbox" && due.length > 0 && (
              <p className="flex items-center gap-1.5 border-b border-line bg-warn/[0.07] px-4 py-2 text-[12px] text-warn">
                <IconClock size={13} /> {due.length} follow-up{due.length > 1 ? "s" : ""} due
              </p>
            )}
            <ul className="max-h-[70dvh] overflow-y-auto">
              {list.map((o) => {
                const p = byId.get(o.founder_id);
                if (!p) return null;
                const isDue = due.includes(o);
                return (
                  <li key={o.founder_id}>
                    <Link href={`/messages?id=${encodeURIComponent(o.founder_id)}`}
                      className={cx("block border-b border-line px-4 py-3 transition-colors last:border-0",
                        selected?.founder_id === o.founder_id ? "bg-hover" : "hover:bg-panel-2")}>
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-[13.5px] font-medium">
                          {p.name} <span className="font-normal text-fg-3">· {p.startup.name}</span>
                        </span>
                        <span className="shrink-0 text-[11.5px] text-fg-4">{timeAgo(o.updated_at)}</span>
                      </div>
                      <p className="mt-0.5 truncate text-[12.5px] text-fg-2">{o.subject || "(no subject)"}</p>
                      {o.status !== "draft" && (
                        <p className={cx("mt-1 text-[11.5px]", isDue ? "text-warn" : "text-fg-4")}>
                          {isDue ? `Follow-up due ${shortDate(o.follow_up_at)}` : STATUS[o.status]}
                        </p>
                      )}
                    </Link>
                  </li>
                );
              })}
              {!list.length && <li className="px-4 py-10 text-center text-[13px] text-fg-3">Nothing here yet.</li>}
            </ul>
          </aside>

          {/* editor or sent message */}
          <div className="min-w-0">
            {selected && f ? (
              selected.status === "draft" ? (
                <DraftEditor key={selected.founder_id + selected.updated_at} founderId={f.id} company={f.startup.name}
                  initial={{ subject: selected.subject, body: selected.body, to: selected.to_email || f.email?.email || "",
                    jd: selected.jd ?? "" }}
                  emailLabel={emailLabel(f.email)} alternatives={f.email?.alternatives ?? []}
                  fallback={f.email?.fallback?.email ?? null} cv={cv} userEmail={user.email}
                  aiReady={llmConfigured()} smtpReady={smtpReady()} />
              ) : (
                <div className="card overflow-hidden">
                  {(sp.sent === "smtp" || sp.sent === "gmail") && (
                    <p className="border-b border-line bg-ok/[0.08] px-5 py-2.5 text-[13px] text-ok">
                      {sp.sent === "smtp"
                        ? `Test email sent to ${user.email}${cv ? ` with ${cv.name} attached` : ""}. Check your inbox.`
                        : `Gmail opened with this email addressed to ${user.email}${cv ? `. Attach ${cv.name} there before sending` : ""}. ${f.name} has moved to Contacted.`}
                    </p>
                  )}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-3">
                    <div>
                      <p className="text-[12px] text-fg-3">Sent {shortDate(selected.sent_at)} as a test to you</p>
                      <p className="text-[14.5px] font-medium">{selected.subject}</p>
                    </div>
                    <Badge tone={selected.status === "contacted" ? "default" : "ok"}>{STATUS[selected.status]}</Badge>
                  </div>
                  <p className="border-b border-line px-5 py-2.5 font-mono text-[12.5px] text-fg-3">To {selected.to_email || "no address"}</p>
                  <pre className="whitespace-pre-wrap px-6 py-5 font-sans text-[14.5px] leading-[1.7] text-fg-2">{selected.body}</pre>
                  <div className="border-t border-line px-5 py-3 text-[13px]">
                    <Link href="/pipeline" className="text-fg-2 hover:text-fg">Update status in Pipeline</Link>
                  </div>
                </div>
              )
            ) : (
              <EmptyState title="Select a message" body="Pick a draft on the left to review it beside the founder's profile." />
            )}
          </div>

          {/* profile beside the draft */}
          {f && (
            <aside className="space-y-4 lg:col-span-2 xl:col-span-1">
              <div className="card p-5">
                <div className="flex items-center gap-3">
                  <Avatar name={f.name} size={44} />
                  <div className="min-w-0">
                    <Link href={`/people/${encodeURIComponent(f.id)}`} className="block truncate text-[15px] font-semibold tracking-[-0.02em] hover:underline">
                      {f.name}
                    </Link>
                    <p className="truncate text-[13px] text-fg-2">{f.role} at {f.startup.name}</p>
                    <p className="text-[12px] text-fg-3">{f.startup.city}</p>
                  </div>
                </div>
                <div className="mt-4 flex items-center justify-between border-t border-line pt-3 text-[12.5px]">
                  <span className="text-fg-3">Email</span>
                  <EmailPill label={emailLabel(f.email)} />
                </div>
              </div>
              <div className="card">
                <p className="border-b border-line px-5 py-3 text-[13.5px] font-semibold tracking-[-0.02em]">Built from</p>
                {used.length ? (
                  <ul className="divide-y divide-line">
                    {used.map((r) => (
                      <li key={r.text} className="px-5 py-3">
                        <p className="text-[13px] font-medium">{r.text}</p>
                        {quoteOf(r.evidence)
                          ? <p className="mt-1 line-clamp-3 text-[12px] leading-relaxed text-fg-3">&ldquo;{quoteOf(r.evidence)}&rdquo;</p>
                          : isCurated(r.evidence) && <p className="mt-1 text-[11.5px] text-fg-4">From hand research</p>}
                        {r.source && /^https?:/.test(r.source) && (
                          <a href={r.source} target="_blank" rel="noopener noreferrer"
                            className="mt-1 inline-flex items-center gap-1 font-mono text-[11px] text-fg-3 hover:text-fg">
                            <IconLink size={11} />{domainOf(r.source)}
                          </a>
                        )}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="px-5 py-4 text-[12.5px] leading-relaxed text-fg-3">
                    No personal overlap, so the draft talks about the startup instead of inventing common ground.
                  </p>
                )}
              </div>
            </aside>
          )}
        </div>
      )}
    </>
  );
}
