"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { createDrafts } from "@/app/actions/app";
import type { EmailLabel } from "@/lib/types";
import { IconMail, IconSearch, IconX } from "./icons";
import { Avatar, Button, EmailPill, cx } from "./ui";

export type PersonRow = {
  id: string; rank: number; score: number; name: string; role: string; startup: string; sector: string;
  city: string; college: string; connection: string; shared: string[]; email: EmailLabel; hiring: boolean;
  outreach: string | null;
};

const FILTERS = [
  { id: "shared", label: "Something in common", test: (r: PersonRow) => r.shared.length > 0 },
  { id: "verified", label: "Verified email", test: (r: PersonRow) => r.email === "verified" },
  { id: "hiring", label: "Hiring now", test: (r: PersonRow) => r.hiring },
  { id: "new", label: "Not contacted", test: (r: PersonRow) => !r.outreach },
] as const;

const OUTREACH_LABEL: Record<string, string> = {
  draft: "Draft", contacted: "Contacted", replied: "Replied", meeting: "Meeting", completed: "Done",
};

export function PeopleTable({ rows, sectors }: { rows: PersonRow[]; sectors: string[] }) {
  const [q, setQ] = useState("");
  const [on, setOn] = useState<string[]>([]);
  const [sector, setSector] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [pending, start] = useTransition();

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return rows.filter((r) =>
      (!needle || [r.name, r.startup, r.role, r.college, r.city, r.sector].join(" ").toLowerCase().includes(needle)) &&
      (!sector || r.sector === sector) &&
      FILTERS.every((f) => !on.includes(f.id) || f.test(r)));
  }, [rows, q, on, sector]);

  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const allShown = shown.length > 0 && shown.every((r) => picked.includes(r.id));

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-[300px]">
          <IconSearch size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-fg-4" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search people, startups, colleges"
            aria-label="Search" className="field h-9 rounded-full pl-9 text-[13.5px]" />
        </div>
        {FILTERS.map((f) => {
          const active = on.includes(f.id);
          return (
            <button key={f.id} type="button" aria-pressed={active}
              onClick={() => setOn(active ? on.filter((x) => x !== f.id) : [...on, f.id])}
              className={cx("h-9 rounded-full border px-3.5 text-[13px] transition-colors",
                active ? "border-fg/50 bg-fg text-bg" : "border-line-2 bg-panel-2 text-fg-2 hover:border-[#3a3a42] hover:text-fg")}>
              {f.label}
            </button>
          );
        })}
        <select value={sector} onChange={(e) => setSector(e.target.value)} aria-label="Sector"
          className="field h-9 w-auto rounded-full py-0 pr-8 text-[13px]">
          <option value="">All sectors</option>
          {sectors.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <span className="ml-auto text-[12.5px] text-fg-3">{shown.length} of {rows.length}</span>
      </div>

      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[980px] text-left text-[13.5px]">
            <thead>
              <tr className="border-b border-line text-[12px] text-fg-3">
                <th className="w-10 py-3 pl-4">
                  <input type="checkbox" aria-label="Select all shown" checked={allShown}
                    onChange={() => setPicked(allShown ? [] : shown.slice(0, 25).map((r) => r.id))}
                    className="h-3.5 w-3.5 accent-[var(--color-accent)]" />
                </th>
                <th className="w-14 py-3 pl-2 font-medium">Rank</th>
                <th className="py-3 font-medium">Person</th>
                <th className="py-3 font-medium">Startup</th>
                <th className="py-3 font-medium">Sector</th>
                <th className="py-3 font-medium">College</th>
                <th className="py-3 font-medium">Connection</th>
                <th className="py-3 pr-4 font-medium">Email</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r.id} className={cx("group border-b border-line last:border-0 transition-colors hover:bg-panel-2",
                  picked.includes(r.id) && "bg-panel-2")}>
                  <td className="py-3 pl-4">
                    <input type="checkbox" aria-label={`Select ${r.name}`} checked={picked.includes(r.id)}
                      onChange={() => toggle(r.id)} className="h-3.5 w-3.5 accent-[var(--color-accent)]" />
                  </td>
                  <td className="py-3 pl-2 font-mono text-[12.5px] text-fg-3">{r.rank}</td>
                  <td className="py-3 pr-3">
                    <Link href={`/people/${encodeURIComponent(r.id)}`} className="flex items-center gap-2.5">
                      <Avatar name={r.name} size={28} />
                      <span className="min-w-0">
                        <span className="block truncate font-medium group-hover:text-white">{r.name}</span>
                        <span className="block max-w-[200px] truncate text-[12px] text-fg-3">{r.role}</span>
                      </span>
                    </Link>
                  </td>
                  <td className="py-3 pr-3 text-fg-2">{r.startup}</td>
                  <td className="py-3 pr-3 text-fg-3">{r.sector || "-"}</td>
                  <td className="max-w-[160px] truncate py-3 pr-3 text-fg-3">{r.college || "-"}</td>
                  <td className="w-[30%] min-w-[240px] py-3 pr-4">
                    <span className={cx("line-clamp-2 text-[13px] leading-snug", r.shared.length ? "text-fg" : "text-fg-3")}>
                      {r.shared.length > 0 && <span className="mr-1.5 inline-block h-1.5 w-1.5 rounded-full bg-accent align-middle" />}
                      {r.connection}
                    </span>
                  </td>
                  <td className="py-3 pr-4">
                    <div className="flex items-center justify-between gap-3">
                      <EmailPill label={r.email} />
                      {r.outreach && (
                        <span className="rounded-md border border-line-2 px-1.5 text-[11px] text-fg-3">{OUTREACH_LABEL[r.outreach]}</span>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {!shown.length && (
                <tr><td colSpan={8} className="py-16 text-center text-[13.5px] text-fg-3">No one matches these filters.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {picked.length > 0 && (
        <div className="fixed inset-x-0 bottom-6 z-40 flex justify-center px-4">
          <div className="flex animate-rise items-center gap-3 rounded-full border border-line-2 bg-panel-2 py-2 pl-4 pr-2 shadow-[0_20px_60px_-15px_rgba(0,0,0,0.9)]">
            <span className="text-[13.5px]"><span className="font-semibold">{picked.length}</span> selected</span>
            <button type="button" onClick={() => setPicked([])} aria-label="Clear selection"
              className="rounded-full p-1 text-fg-3 hover:bg-hover hover:text-fg"><IconX size={14} /></button>
            <Button variant="primary" size="sm" disabled={pending}
              onClick={() => start(() => createDrafts(picked))}>
              <IconMail size={14} /> {pending ? "Drafting" : `Draft ${picked.length} email${picked.length > 1 ? "s" : ""}`}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
