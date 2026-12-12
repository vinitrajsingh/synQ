"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef, useState } from "react";
import { saveBackground, type BackgroundState } from "@/app/actions/app";
import type { Answers } from "@/lib/types";
import { IconCheck, IconUpload, IconX } from "./icons";
import { Button, cx } from "./ui";

const ROLES = ["Engineering", "Product", "Design", "Data", "Growth", "Business"];

function ChipToggle({ name, value, defaultChecked }: { name: string; value: string; defaultChecked?: boolean }) {
  return (
    <label className="cursor-pointer">
      <input type="checkbox" name={name} value={value} defaultChecked={defaultChecked} className="peer sr-only" />
      <span className="inline-flex h-8 items-center rounded-full border border-line-2 bg-panel-2 px-3 text-[13px] text-fg-2 transition-colors hover:border-[#3a3a42] peer-checked:border-fg/60 peer-checked:bg-fg peer-checked:text-bg peer-focus-visible:outline-2 peer-focus-visible:outline-accent">
        {value}
      </span>
    </label>
  );
}

function TagInput({ name, initial, placeholder }: { name: string; initial: string[]; placeholder: string }) {
  const [tags, setTags] = useState<string[]>(initial);
  const [text, setText] = useState("");
  const add = (raw: string) => {
    const v = raw.trim().replace(/,$/, "");
    if (v && !tags.some((t) => t.toLowerCase() === v.toLowerCase()) && tags.length < 12) setTags([...tags, v]);
    setText("");
  };
  return (
    <div className="field flex min-h-[42px] flex-wrap items-center gap-1.5 py-1.5">
      <input type="hidden" name={name} value={tags.join(", ")} />
      {tags.map((t) => (
        <span key={t} className="inline-flex items-center gap-1 rounded-md bg-hover px-2 py-0.5 text-[13px]">
          {t}
          <button type="button" aria-label={`Remove ${t}`} onClick={() => setTags(tags.filter((x) => x !== t))}
            className="text-fg-3 hover:text-fg"><IconX size={12} /></button>
        </span>
      ))}
      <input
        value={text}
        onChange={(e) => (e.target.value.endsWith(",") ? add(e.target.value) : setText(e.target.value))}
        onKeyDown={(e) => {
          if (e.key === "Enter") { e.preventDefault(); add(text); }
          if (e.key === "Backspace" && !text && tags.length) setTags(tags.slice(0, -1));
        }}
        onBlur={() => text && add(text)}
        placeholder={tags.length ? "" : placeholder}
        className="min-w-[120px] flex-1 bg-transparent py-0.5 text-[14px] outline-none placeholder:text-fg-4"
      />
    </div>
  );
}

export function BackgroundForm({ answers, cvName, hadProfile, sectors }:
  { answers: Answers; cvName: string | null; hadProfile: boolean; sectors: string[] }) {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [state, action, pending] = useActionState<BackgroundState, FormData>(async (prev, fd) => {
    const res = await saveBackground(prev, fd);
    if (res?.ok) setFile(null); // React resets the form after a successful action; the saved CV shows as cvName
    return res;
  }, undefined);
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  // Decided once on mount: the page re-renders with hadProfile=true in the same update that returns state.ok.
  const [firstTime] = useState(!hadProfile);

  useEffect(() => {
    if (state?.ok && firstTime) router.push("/people");
  }, [state, firstTime, router]);

  const pick = (f: File | undefined | null) => {
    if (!f || !inputRef.current) return;
    const dt = new DataTransfer();
    dt.items.add(f);
    inputRef.current.files = dt.files;
    setFile(f);
  };

  return (
    <form action={action} className="space-y-8">
      {/* CV */}
      <section>
        <h2 className="text-[15px] font-semibold tracking-[-0.02em]">Your CV</h2>
        <p className="mb-3 mt-0.5 text-[13px] text-fg-3">PDF, DOCX or TXT, up to 4 MB. We read your education, experience and skills.</p>
        <label
          onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => { e.preventDefault(); setDragging(false); pick(e.dataTransfer.files?.[0]); }}
          className={cx(
            "flex cursor-pointer items-center gap-4 rounded-xl border border-dashed px-5 py-5 transition-colors",
            dragging ? "border-accent bg-accent/5" : "border-line-2 bg-panel hover:border-[#3a3a42] hover:bg-panel-2",
          )}
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-line-2 bg-panel-2 text-fg-2">
            {file || cvName ? <IconCheck size={18} className="text-ok" /> : <IconUpload size={18} />}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[14px] font-medium">
              {file ? file.name : cvName ? cvName : "Drop your CV here, or browse"}
            </span>
            <span className="block text-[12.5px] text-fg-3">
              {file ? `${Math.round(file.size / 1024)} KB, ready to read` : cvName ? "Uploaded. Drop a new file to replace it." : "We never share it with anyone."}
            </span>
          </span>
          <input ref={inputRef} type="file" name="cv" accept=".pdf,.docx,.txt,.md" className="sr-only"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        </label>
      </section>

      {/* where */}
      <section className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="hometown" className="label">Where did you grow up?</label>
          <input id="hometown" name="hometown" className="field" placeholder="Jaipur" defaultValue={answers.hometown} />
        </div>
        <div>
          <label htmlFor="current_city" className="label">Where do you live now?</label>
          <input id="current_city" name="current_city" className="field" placeholder="Bengaluru" defaultValue={answers.current_city} />
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="colleges" className="label">College or school <span className="text-fg-4">(if the CV missed it)</span></label>
          <input id="colleges" name="colleges" className="field" placeholder="IIT Roorkee, DPS RK Puram"
            defaultValue={answers.colleges?.join(", ")} />
        </div>
        <div>
          <label htmlFor="past_companies" className="label">Companies and clubs <span className="text-fg-4">(optional)</span></label>
          <input id="past_companies" name="past_companies" className="field" placeholder="Razorpay, SDS Labs"
            defaultValue={answers.past_companies?.join(", ")} />
        </div>
      </section>

      <section>
        <p className="label">Interests and activities</p>
        <TagInput name="interests" initial={answers.interests ?? []} placeholder="Chess, open source, running. Press Enter after each." />
      </section>

      <section>
        <p className="label">What kind of role do you want?</p>
        <div className="flex flex-wrap gap-2">
          {ROLES.map((r) => <ChipToggle key={r} name="roles" value={r} defaultChecked={answers.roles?.includes(r)} />)}
        </div>
      </section>

      <section>
        <p className="label">Sectors you care about</p>
        <div className="flex flex-wrap gap-2">
          {sectors.map((s) => <ChipToggle key={s} name="sectors" value={s} defaultChecked={answers.sectors?.includes(s)} />)}
        </div>
      </section>

      <section>
        <p className="label">Team size you prefer</p>
        <div className="inline-flex rounded-full border border-line-2 bg-panel-2 p-1">
          {([["early", "Early, under 50"], ["growth", "Growth, 50 to 500"], ["any", "Any size"]] as const).map(([v, l]) => (
            <label key={v} className="cursor-pointer">
              <input type="radio" name="team_size_pref" value={v} defaultChecked={(answers.team_size_pref ?? "any") === v} className="peer sr-only" />
              <span className="block rounded-full px-3.5 py-1.5 text-[13px] text-fg-3 transition-colors hover:text-fg peer-checked:bg-hover peer-checked:text-fg">
                {l}
              </span>
            </label>
          ))}
        </div>
      </section>

      <section>
        <label htmlFor="about" className="label">One line about you <span className="text-fg-4">(used in your emails)</span></label>
        <textarea id="about" name="about" rows={2} maxLength={300} className="field resize-none"
          placeholder="a final-year CS student who builds full-stack products with Python and React"
          defaultValue={answers.about} />
      </section>

      <section className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="linkedin" className="label">LinkedIn URL <span className="text-fg-4">(for your sign-off)</span></label>
          <input id="linkedin" name="linkedin" className="field" placeholder="linkedin.com/in/you" defaultValue={answers.linkedin} />
        </div>
        <div>
          <label htmlFor="website" className="label">GitHub or portfolio <span className="text-fg-4">(optional)</span></label>
          <input id="website" name="website" className="field" placeholder="github.com/you" defaultValue={answers.website} />
        </div>
      </section>

      <div className="sticky bottom-0 -mx-1 flex flex-wrap items-center gap-3 border-t border-line bg-bg/90 px-1 py-4 backdrop-blur">
        <Button type="submit" variant="primary" size="lg" disabled={pending}>
          {pending ? "Reading your background" : firstTime ? "Save and see my people" : "Save changes"}
        </Button>
        {state?.error && <p role="alert" className="text-[13px] text-bad">{state.error}</p>}
        {state?.ok && !firstTime && (
          <p className="inline-flex items-center gap-1.5 text-[13px] text-ok"><IconCheck size={14} /> Saved. Your matches are updated.</p>
        )}
      </div>
    </form>
  );
}
