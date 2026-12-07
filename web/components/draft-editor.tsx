"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { regenerateDraft, removeFromPipeline, saveDraft, sendTestEmail } from "@/app/actions/app";
import type { EmailLabel } from "@/lib/types";
import { IconCheck, IconCopy, IconPaperclip, IconRefresh, IconSend, IconShield, IconTrash } from "./icons";
import { Button, EmailPill, cx } from "./ui";

type Props = {
  founderId: string;
  founderName: string;
  initial: { subject: string; body: string; to: string };
  emailLabel: EmailLabel;
  alternatives: string[];
  fallback: string | null;
  cvName: string | null;
  userEmail: string;
};

export function DraftEditor(p: Props) {
  const router = useRouter();
  const [subject, setSubject] = useState(p.initial.subject);
  const [body, setBody] = useState(p.initial.body);
  const [to, setTo] = useState(p.initial.to);
  const [dirty, setDirty] = useState(false);
  const [note, setNote] = useState<{ tone: "ok" | "bad"; text: string } | null>(null);
  const [pending, start] = useTransition();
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
    setTimeout(() => setNote(null), 4000);
  };
  const edit = <T,>(set: (v: T) => void) => (v: T) => { set(v); setDirty(true); };
  const options = [...new Set([p.initial.to, ...p.alternatives, p.fallback].filter(Boolean) as string[])];

  return (
    <div className="card overflow-hidden">
      <div className="flex items-start gap-2 border-b border-line bg-accent/[0.05] px-5 py-2.5 text-[12.5px] text-fg-2">
        <IconShield size={14} className="mt-0.5 shrink-0 text-accent" />
        <span>Test mode. Sending delivers this to <span className="font-medium text-fg">{p.userEmail}</span>, never to the founder.</span>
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

      <div className="flex flex-wrap items-center gap-1.5 border-b border-line px-4 py-2">
        <Button variant="ghost" size="sm" disabled={pending} title="Write it again from your shared facts"
          onClick={() => start(async () => {
            const d = await regenerateDraft(p.founderId);
            setSubject(d.subject); setBody(d.body); setDirty(false);
            flash("ok", "Rewritten from your shared facts.");
          })}>
          <IconRefresh size={14} /> Regenerate
        </Button>
        <Button variant="ghost" size="sm" onClick={async () => {
          await navigator.clipboard.writeText(`${subject}\n\n${body}`).catch(() => {});
          flash("ok", "Copied subject and message.");
        }}>
          <IconCopy size={14} /> Copy
        </Button>
        {p.cvName ? (
          <span className="ml-1 inline-flex items-center gap-1.5 rounded-full border border-line-2 px-2.5 py-1 text-[12px] text-fg-2" title="Attached to test sends">
            <IconPaperclip size={13} /> {p.cvName}
          </span>
        ) : (
          <span className="ml-1 text-[12px] text-fg-4">No CV attached</span>
        )}
      </div>

      <textarea ref={area} value={body} onChange={(e) => edit(setBody)(e.target.value)} aria-label="Message"
        className="block min-h-[320px] w-full resize-none bg-transparent px-6 py-5 text-[14.5px] leading-[1.7] outline-none" />

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3">
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="sm" disabled={pending} aria-label="Delete draft" title="Delete draft"
            onClick={() => start(async () => {
              await removeFromPipeline(p.founderId);
              router.push("/messages");
            })}>
            <IconTrash size={14} />
          </Button>
          {note && (
            <span className={cx("inline-flex items-center gap-1.5 text-[12.5px]", note.tone === "ok" ? "text-ok" : "text-bad")}>
              {note.tone === "ok" && <IconCheck size={13} />}{note.text}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" disabled={pending || !dirty}
            onClick={() => start(async () => {
              await saveDraft(p.founderId, { subject, body, to });
              setDirty(false);
              flash("ok", "Draft saved.");
            })}>
            {dirty ? "Save draft" : "Saved"}
          </Button>
          <Button variant="primary" size="sm" disabled={pending || !subject.trim() || !body.trim()}
            onClick={() => start(async () => {
              const res = await sendTestEmail(p.founderId, { subject, body, to });
              if (!res.ok) return flash("bad", res.error);
              if (res.mode === "gmail" && res.url) window.open(res.url, "_blank", "noopener,noreferrer");
              setDirty(false);
              router.push(`/messages?id=${encodeURIComponent(p.founderId)}&sent=${res.mode}`);
            })}>
            <IconSend size={14} /> {pending ? "Working" : "Send test to me"}
          </Button>
        </div>
      </div>
    </div>
  );
}
