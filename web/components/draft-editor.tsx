"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { removeFromPipeline, saveDraft } from "@/app/actions/app";
import type { EmailLabel } from "@/lib/types";
import { IconCheck, IconCopy, IconPaperclip, IconSend, IconShield, IconSpark, IconTrash } from "./icons";
import { Badge, Button, EmailPill, cx } from "./ui";

type Props = {
  founderId: string;
  company: string;
  initial: { subject: string; body: string; to: string; jd: string };
  emailLabel: EmailLabel;
  alternatives: string[];
  fallback: string | null;
  cv: { name: string; size: number } | null;
  userEmail: string;
  aiReady: boolean;
  smtpReady: boolean;
};

type Generated = { subject: string; body: string; matchedKeywords: string[]; jdKeywords: string[]; engine: "ai" | "fallback"; note?: string };

const MIN = 110;
const MAX = 150;
const wordCount = (body: string) => (body.split(/\n\nBest,\n/)[0].match(/[A-Za-z0-9][\w'%./+-]*/g) ?? []).length;
const fileSize = (n: number) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

export function DraftEditor(p: Props) {
  const router = useRouter();
  const [subject, setSubject] = useState(p.initial.subject);
  const [body, setBody] = useState(p.initial.body);
  const [to, setTo] = useState(p.initial.to);
  const [jd, setJd] = useState(p.initial.jd);
  const [gen, setGen] = useState<Generated | null>(null);
  const [dirty, setDirty] = useState(false);
  const [note, setNote] = useState<{ tone: "ok" | "bad"; text: string } | null>(null);
  const [pending, start] = useTransition();
  const [generating, setGenerating] = useState(false);
  const area = useRef<HTMLTextAreaElement>(null);

  // grow the editor with its content
  useEffect(() => {
    const el = area.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight + 2}px`;
  }, [body]);

  const flash = (tone: "ok" | "bad", text: string) => {
    setNote({ tone, text });
    setTimeout(() => setNote(null), 5000);
  };
  const edit = <T,>(set: (v: T) => void) => (v: T) => { set(v); setDirty(true); };
  const options = [...new Set([p.initial.to, ...p.alternatives, p.fallback].filter(Boolean) as string[])];
  const count = wordCount(body);
  const inRange = count >= MIN && count <= MAX;

  async function generate() {
    setGenerating(true);
    try {
      const res = await fetch("/api/generate-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ founderProfile: { id: p.founderId }, jobDescription: jd }),
      });
      const data = await res.json();
      if (!res.ok) return flash("bad", data.error ?? "Couldn't write the email.");
      setSubject(data.subject);
      setBody(data.body);
      setGen(data);
      setDirty(false);
      flash("ok", data.engine === "ai" ? "Written by AI from your CV and the JD." : data.note ?? "Written from your CV lines.");
    } catch {
      flash("bad", "Couldn't reach the server. Try again.");
    } finally {
      setGenerating(false);
    }
  }

  async function send() {
    const res = await fetch("/api/send-email", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ founderId: p.founderId, to, subject, body }),
    });
    const data = await res.json();
    if (!data.ok) return flash("bad", data.error ?? "The test email couldn't be sent.");
    if (data.mode === "gmail" && data.url) window.open(data.url, "_blank", "noopener,noreferrer");
    setDirty(false);
    router.push(`/messages?id=${encodeURIComponent(p.founderId)}&sent=${data.mode}`);
  }

  return (
    <div className="card overflow-hidden">
      <div className="flex items-start gap-2 border-b border-line bg-accent/[0.05] px-5 py-2.5 text-[12.5px] text-fg-2">
        <IconShield size={14} className="mt-0.5 shrink-0 text-accent" />
        <span>Safe test mode. Sending delivers this to <span className="font-medium text-fg">{p.userEmail}</span>, never to the founder.</span>
      </div>

      {/* target role */}
      <div className="border-b border-line px-5 py-4">
        <div className="mb-2 flex items-center justify-between gap-3">
          <label htmlFor="jd" className="text-[13px] font-medium">Target job description</label>
          <span className="text-[11.5px] text-fg-4">Paste the role you want at {p.company}. Optional, but it sharpens the email.</span>
        </div>
        <textarea id="jd" value={jd} onChange={(e) => edit(setJd)(e.target.value)} rows={3} maxLength={8000}
          placeholder="e.g. Backend Engineer. Build low-latency payment APIs, own services end to end, work with Go, Postgres and Kafka..."
          className="field resize-y text-[13px] leading-relaxed" />
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button variant="accent" size="sm" onClick={generate} disabled={generating || pending}>
            <IconSpark size={14} /> {generating ? "Writing your email" : body ? "Regenerate AI Cold Mail" : "Generate AI Cold Mail"}
          </Button>
          {!p.aiReady && <span className="text-[12px] text-fg-4">AI isn&apos;t set up yet, so drafts are built from your CV lines.</span>}
          {gen && (
            <Badge tone={gen.engine === "ai" ? "accent" : "default"}>{gen.engine === "ai" ? "Written by AI" : "Written from your CV"}</Badge>
          )}
        </div>
        {gen && gen.jdKeywords.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-[11.5px] text-fg-3">JD keywords</span>
            {gen.jdKeywords.map((k) => {
              const has = gen.matchedKeywords.some((m) => m.toLowerCase() === k.toLowerCase());
              return (
                <span key={k} title={has ? "Also in your CV" : "Not found in your CV"}
                  className={cx("rounded-full border px-2 py-0.5 text-[11.5px]",
                    has ? "border-ok/30 bg-ok/10 text-ok" : "border-line-2 text-fg-4")}>
                  {has && <IconCheck size={10} className="mr-0.5 inline" />}{k}
                </span>
              );
            })}
          </div>
        )}
      </div>

      <div className="grid grid-cols-[64px_1fr] items-center gap-3 border-b border-line px-5 py-3">
        <label htmlFor="to" className="text-[12.5px] text-fg-3">To</label>
        <div className="flex flex-wrap items-center gap-3">
          <input id="to" list="to-options" value={to} onChange={(e) => edit(setTo)(e.target.value)}
            className="min-w-0 flex-1 bg-transparent font-mono text-[13.5px] outline-none" placeholder="founder@startup.com" />
          <datalist id="to-options">{options.map((o) => <option key={o} value={o} />)}</datalist>
          <EmailPill label={to === p.initial.to ? p.emailLabel : "guess"} />
        </div>
      </div>
      <div className="grid grid-cols-[64px_1fr] items-center gap-3 border-b border-line px-5 py-3">
        <label htmlFor="subject" className="text-[12.5px] text-fg-3">Subject</label>
        <input id="subject" value={subject} onChange={(e) => edit(setSubject)(e.target.value)} maxLength={200}
          className="bg-transparent text-[14.5px] font-medium outline-none" />
      </div>

      <textarea ref={area} value={body} onChange={(e) => edit(setBody)(e.target.value)} aria-label="Message"
        placeholder="Click Generate AI Cold Mail to write this email."
        className="block min-h-[280px] w-full resize-none bg-transparent px-6 py-5 text-[14.5px] leading-[1.7] outline-none placeholder:text-fg-4" />

      {/* attachment + length */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-5 py-3">
        {p.cv ? (
          <span className="inline-flex items-center gap-2 rounded-lg border border-line-2 bg-panel-2 px-3 py-1.5 text-[12.5px]"
            title={p.smtpReady ? "Attached to the test email" : "Attach it by hand in Gmail (compose links can't carry files)"}>
            <IconPaperclip size={14} className="text-fg-2" />
            <span className="max-w-[220px] truncate font-medium">{p.cv.name}</span>
            <span className="text-fg-3">{fileSize(p.cv.size)}</span>
          </span>
        ) : (
          <Link href="/background" className="text-[12.5px] text-warn hover:underline">No CV uploaded. Add one to attach it.</Link>
        )}
        {body && (
          <span className={cx("font-mono text-[11.5px]", inRange ? "text-ok" : "text-warn")}>
            {count} words · aim for {MIN} to {MAX}
          </span>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3">
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="sm" disabled={pending} aria-label="Delete draft" title="Delete draft"
            onClick={() => start(async () => {
              await removeFromPipeline(p.founderId);
              router.push("/messages");
            })}>
            <IconTrash size={14} />
          </Button>
          <Button variant="ghost" size="sm" onClick={async () => {
            await navigator.clipboard.writeText(`${subject}\n\n${body}`).catch(() => {});
            flash("ok", "Copied subject and message.");
          }}>
            <IconCopy size={14} /> Copy
          </Button>
          {note && (
            <span className={cx("ml-1 inline-flex items-center gap-1.5 text-[12.5px]", note.tone === "ok" ? "text-ok" : "text-bad")}>
              {note.tone === "ok" && <IconCheck size={13} />}{note.text}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" disabled={pending || !dirty}
            onClick={() => start(async () => {
              await saveDraft(p.founderId, { subject, body, to, jd });
              setDirty(false);
              flash("ok", "Draft saved.");
            })}>
            {dirty ? "Save draft" : "Saved"}
          </Button>
          <Button variant="primary" size="sm" disabled={pending || generating || !subject.trim() || !body.trim()}
            onClick={() => start(send)}>
            <IconSend size={14} /> Send test to me
          </Button>
        </div>
      </div>
    </div>
  );
}
