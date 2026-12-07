"use client";

import Link from "next/link";
import { useOptimistic, useState, useTransition } from "react";
import { moveTo, removeFromPipeline, updateNextStep } from "@/app/actions/app";
import type { OutreachStatus } from "@/lib/types";
import { IconArrowLeft, IconArrowRight, IconClock, IconTrash } from "./icons";
import { Avatar, Button, cx, shortDate, timeAgo } from "./ui";

export type Card = {
  id: string; name: string; role: string; startup: string; status: OutreachStatus; sentAt: string | null;
  updatedAt: string; nextStep: string; due: string | null; overdue: boolean;
};

const COLUMNS: { id: OutreachStatus; title: string; hint: string }[] = [
  { id: "contacted", title: "Contacted", hint: "Waiting for a response" },
  { id: "replied", title: "Replied", hint: "Ready for your next move" },
  { id: "meeting", title: "Meeting set", hint: "Upcoming conversations" },
  { id: "completed", title: "Completed", hint: "Coffee chats you have had" },
];
const ORDER = COLUMNS.map((c) => c.id);

function CardView({ c, onMove }: { c: Card; onMove: (s: OutreachStatus) => void }) {
  const [editing, setEditing] = useState(false);
  const [step, setStep] = useState(c.nextStep);
  const [due, setDue] = useState(c.due ? c.due.slice(0, 10) : "");
  const [pending, start] = useTransition();
  const i = ORDER.indexOf(c.status);
  const overdue = c.overdue;

  return (
    <div className="group rounded-xl border border-line bg-panel-2 p-3.5 transition-colors hover:border-line-2">
      <div className="flex items-start gap-2.5">
        <Avatar name={c.name} size={30} />
        <div className="min-w-0 flex-1">
          <Link href={`/people/${encodeURIComponent(c.id)}`} className="block truncate text-[13.5px] font-medium hover:underline">{c.name}</Link>
          <p className="truncate text-[12px] text-fg-3">{c.role} at {c.startup}</p>
        </div>
      </div>

      {editing ? (
        <form className="mt-3 space-y-2" onSubmit={(e) => {
          e.preventDefault();
          start(async () => { await updateNextStep(c.id, step, due); setEditing(false); });
        }}>
          <input autoFocus value={step} onChange={(e) => setStep(e.target.value)} maxLength={200}
            placeholder="Next step, e.g. confirm Tuesday 5:30" className="field py-1.5 text-[12.5px]" />
          <div className="flex items-center gap-2">
            <input type="date" value={due} onChange={(e) => setDue(e.target.value)} className="field w-auto py-1 text-[12px]" />
            <Button type="submit" size="sm" variant="primary" disabled={pending} className="h-7">Save</Button>
            <Button type="button" size="sm" variant="ghost" className="h-7" onClick={() => setEditing(false)}>Cancel</Button>
          </div>
        </form>
      ) : (
        <button type="button" onClick={() => setEditing(true)}
          className="mt-3 flex w-full items-center gap-2 text-left text-[12px]">
          <span className="shrink-0 text-fg-4">{timeAgo(c.sentAt ?? c.updatedAt)}</span>
          {c.nextStep ? (
            <span className={cx("truncate", overdue ? "text-warn" : "text-accent-2")}>
              {c.nextStep}{c.due ? ` · ${shortDate(c.due)}` : ""}
            </span>
          ) : c.due ? (
            <span className={cx("inline-flex items-center gap-1", overdue ? "text-warn" : "text-fg-3")}>
              <IconClock size={12} /> Follow up {shortDate(c.due)}
            </span>
          ) : (
            <span className="text-fg-4 group-hover:text-fg-3">Add a next step</span>
          )}
        </button>
      )}

      <div className="mt-3 flex items-center justify-between border-t border-line pt-2.5 opacity-70 transition-opacity group-hover:opacity-100">
        <button type="button" aria-label="Remove from pipeline" title="Remove"
          onClick={() => start(() => removeFromPipeline(c.id))}
          className="rounded-md p-1 text-fg-4 hover:bg-hover hover:text-fg"><IconTrash size={13} /></button>
        <div className="flex items-center gap-1">
          {i > 0 && (
            <button type="button" onClick={() => onMove(ORDER[i - 1])} aria-label={`Move back to ${COLUMNS[i - 1].title}`}
              className="rounded-md p-1 text-fg-3 hover:bg-hover hover:text-fg"><IconArrowLeft size={13} /></button>
          )}
          {i < ORDER.length - 1 && (
            <button type="button" onClick={() => onMove(ORDER[i + 1])}
              className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-[12px] text-fg-2 hover:bg-hover hover:text-fg">
              {COLUMNS[i + 1].title} <IconArrowRight size={12} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export function PipelineBoard({ cards }: { cards: Card[] }) {
  const [, start] = useTransition();
  const [optimistic, apply] = useOptimistic(cards, (state, { id, status }: { id: string; status: OutreachStatus }) =>
    state.map((c) => (c.id === id ? { ...c, status } : c)));

  const move = (id: string, status: OutreachStatus) =>
    start(async () => {
      apply({ id, status });
      await moveTo(id, status);
    });

  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
      {COLUMNS.map((col) => {
        const items = optimistic.filter((c) => c.status === col.id);
        return (
          <section key={col.id} className="card flex min-h-[300px] flex-col">
            <header className="flex items-start justify-between border-b border-line px-4 py-3">
              <div>
                <h2 className="text-[14px] font-semibold tracking-[-0.02em]">{col.title}</h2>
                <p className="text-[12px] text-fg-3">{col.hint}</p>
              </div>
              <span className="rounded-md bg-panel-2 px-1.5 py-0.5 font-mono text-[11.5px] text-fg-2">{items.length}</span>
            </header>
            <div className="flex-1 space-y-2.5 p-3">
              {items.map((c) => <CardView key={c.id} c={c} onMove={(s) => move(c.id, s)} />)}
              {!items.length && <p className="px-2 py-8 text-center text-[12.5px] text-fg-4">Nobody here yet</p>}
            </div>
          </section>
        );
      })}
    </div>
  );
}
