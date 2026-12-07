import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { getFounders, listOutreach } from "@/lib/data";
import { dueFollowUps, peopleRows } from "@/lib/views";
import { draftTopMatches } from "@/app/actions/app";
import { IconArrowRight, IconClock, IconMail, IconUser } from "@/components/icons";
import { Avatar, Button, EmailPill, EmptyState, LinkButton, cx, shortDate } from "@/components/ui";

export const metadata: Metadata = { title: "Dashboard" };

function greeting() {
  const h = Number(new Date().toLocaleString("en-IN", { hour: "numeric", hour12: false, timeZone: "Asia/Kolkata" }));
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

function Stat({ label, value, hint }: { label: string; value: string | number; hint?: string }) {
  return (
    <div className="card px-5 py-4">
      <p className="text-[12.5px] text-fg-3">{label}</p>
      <p className="mt-1 text-[28px] font-semibold tracking-[-0.04em]">{value}</p>
      {hint && <p className="text-[12px] text-fg-4">{hint}</p>}
    </div>
  );
}

export default async function Dashboard() {
  const user = await requireUser();
  const [rows, items, founders] = await Promise.all([peopleRows(user.id), listOutreach(user.id), getFounders()]);
  const first = user.fullName.split(" ")[0];

  if (!rows) {
    return (
      <>
        <h1 className="mb-6 text-[26px] font-semibold tracking-[-0.035em]">{greeting()}, {first}.</h1>
        <EmptyState title="Start with your background"
          body="Upload your CV and answer a few questions. We'll rank every founder by what you share with them."
          action={<LinkButton href="/background" variant="primary">Add your background <IconArrowRight size={14} /></LinkButton>} />
      </>
    );
  }

  const byId = new Map(founders.map((f) => [f.id, f]));
  const drafts = items.filter((o) => o.status === "draft");
  const sent = items.filter((o) => o.status !== "draft");
  const replied = sent.filter((o) => o.status !== "contacted");
  const due = dueFollowUps(sent);
  const top = rows.filter((r) => !r.outreach).slice(0, 6);
  const withShared = rows.filter((r) => r.shared.length).length;

  return (
    <>
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[26px] font-semibold tracking-[-0.035em]">{greeting()}, {first}.</h1>
          <p className="mt-1 text-[14px] text-fg-3">
            You share something with <span className="text-fg">{withShared}</span> of {rows.length} founders.
          </p>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <section className="card">
          <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
            <h2 className="text-[14px] font-semibold tracking-[-0.02em]">
              Ready to send <span className="ml-1 font-mono text-[12px] font-normal text-fg-3">{drafts.length}</span>
            </h2>
            {drafts.length > 0 && <Link href="/messages" className="text-[12.5px] text-fg-2 hover:text-fg">Review all</Link>}
          </div>
          {drafts.length ? (
            <ul className="divide-y divide-line">
              {drafts.slice(0, 5).map((d) => {
                const f = byId.get(d.founder_id);
                if (!f) return null;
                return (
                  <li key={d.founder_id}>
                    <Link href={`/messages?id=${encodeURIComponent(d.founder_id)}`} className="flex items-center gap-3 px-5 py-3 hover:bg-panel-2">
                      <Avatar name={f.name} size={28} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13.5px] font-medium">{f.name} <span className="font-normal text-fg-3">· {f.startup.name}</span></span>
                        <span className="block truncate text-[12.5px] text-fg-3">{d.subject}</span>
                      </span>
                      <IconArrowRight size={14} className="text-fg-4" />
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="px-5 py-10 text-center">
              <p className="text-[13.5px] text-fg-3">No drafts waiting. Let us write your five best matches.</p>
              <form action={draftTopMatches.bind(null, 5)} className="mt-4">
                <Button type="submit" variant="primary" size="sm"><IconMail size={14} /> Draft today&apos;s 5</Button>
              </form>
            </div>
          )}
        </section>

        <div className="space-y-4">
          <form action={draftTopMatches.bind(null, 5)} className="contents">
            <button type="submit" className="card group block w-full p-5 text-left transition-colors hover:border-line-2">
              <span className="flex items-center gap-2 text-[14px] font-semibold tracking-[-0.02em]">
                <IconMail size={15} className="text-accent" /> Draft today&apos;s emails
              </span>
              <span className="mt-1 block text-[13px] text-fg-3">Five personal drafts for your best matches you haven&apos;t written to.</span>
            </button>
          </form>
          <Link href="/background" className="card group block p-5 transition-colors hover:border-line-2">
            <span className="flex items-center gap-2 text-[14px] font-semibold tracking-[-0.02em]">
              <IconUser size={15} className="text-fg-2" /> Improve your profile
            </span>
            <span className="mt-1 block text-[13px] text-fg-3">Add your hometown and interests. They make for the warmest openings.</span>
          </Link>
          {due.length > 0 && (
            <Link href="/messages?view=followups" className="card block border-warn/25 p-5 transition-colors hover:border-warn/40">
              <span className="flex items-center gap-2 text-[14px] font-semibold tracking-[-0.02em] text-warn">
                <IconClock size={15} /> {due.length} follow-up{due.length > 1 ? "s" : ""} due
              </span>
              <span className="mt-1 block text-[13px] text-fg-3">Oldest from {shortDate(due[due.length - 1].sent_at)}.</span>
            </Link>
          )}
        </div>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Emails sent" value={sent.length} hint="as tests to you" />
        <Stat label="Replies" value={replied.length} />
        <Stat label="Reply rate" value={sent.length ? `${Math.round((100 * replied.length) / sent.length)}%` : "0%"} />
        <Stat label="Meetings" value={sent.filter((o) => o.status === "meeting" || o.status === "completed").length} />
      </div>

      <section className="card mt-4">
        <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
          <h2 className="text-[14px] font-semibold tracking-[-0.02em]">Your best matches</h2>
          <Link href="/people" className="text-[12.5px] text-fg-2 hover:text-fg">See all {rows.length}</Link>
        </div>
        {top.length ? (
          <ul className="grid divide-y divide-line md:grid-cols-2 md:divide-y-0">
            {top.map((r, i) => (
              <li key={r.id} className={cx(i >= 2 && "md:border-t md:border-line", i % 2 === 1 && "md:border-l md:border-line")}>
                <Link href={`/people/${encodeURIComponent(r.id)}`} className="flex items-center gap-3 px-5 py-3.5 hover:bg-panel-2">
                  <span className="w-5 font-mono text-[12px] text-fg-4">{r.rank}</span>
                  <Avatar name={r.name} size={32} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13.5px] font-medium">{r.name} <span className="font-normal text-fg-3">· {r.startup}</span></span>
                    <span className={cx("block truncate text-[12.5px]", r.shared.length ? "text-accent-2" : "text-fg-3")}>{r.connection}</span>
                  </span>
                  <EmailPill label={r.email} />
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="px-5 py-8 text-center text-[13px] text-fg-3">You&apos;ve reached everyone on your list. Nice work.</p>
        )}
      </section>
    </>
  );
}
