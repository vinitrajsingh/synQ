"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import {
  deleteOutreach, getFounder, getMatches, getProfile, listOutreach, saveProfile, setNextStep, setStatus, upsertDraft,
} from "@/lib/data";
import { generateForFounder, sendTestForFounder, type SendResult } from "@/lib/outreach";
import { buildProfile, cvToText } from "@/lib/profile";
import type { Answers, OutreachStatus } from "@/lib/types";

const list = (v: FormDataEntryValue | null) =>
  String(v ?? "").split(/[,\n]/).map((s) => s.trim()).filter(Boolean).slice(0, 20);

export type BackgroundState = { error?: string; ok?: boolean } | undefined;

const url = (v: FormDataEntryValue | null) => {
  const s = String(v ?? "").trim().slice(0, 200);
  if (!s) return "";
  return /^https?:\/\//i.test(s) ? s : `https://${s}`;
};

/* ---------------------------------------------------------------- 1. background */
export async function saveBackground(_: BackgroundState, formData: FormData): Promise<BackgroundState> {
  const user = await requireUser();
  const answers: Answers = {
    hometown: String(formData.get("hometown") ?? "").trim().slice(0, 80),
    current_city: String(formData.get("current_city") ?? "").trim().slice(0, 80),
    colleges: list(formData.get("colleges")),
    past_companies: list(formData.get("past_companies")),
    interests: list(formData.get("interests")),
    roles: formData.getAll("roles").map(String).slice(0, 6),
    sectors: formData.getAll("sectors").map(String).slice(0, 14),
    team_size_pref: (["early", "growth", "any"].includes(String(formData.get("team_size_pref")))
      ? String(formData.get("team_size_pref")) : "any") as Answers["team_size_pref"],
    about: String(formData.get("about") ?? "").trim().slice(0, 300),
    linkedin: url(formData.get("linkedin")),
    website: url(formData.get("website")),
  };

  const file = formData.get("cv");
  let cv: { name: string; mime: string; bytes: Buffer } | null = null;
  let cvText = "";
  let cvName = "";
  if (file instanceof File && file.size > 0) {
    if (file.size > 4 * 1024 * 1024) return { error: "That CV is over 4 MB. Try a smaller PDF." };
    if (!/\.(pdf|docx|txt|md)$/i.test(file.name)) return { error: "Upload a PDF, DOCX or TXT file." };
    try {
      cvText = await cvToText(file);
    } catch {
      return { error: "We couldn't read that file. Export it as a text PDF or DOCX and try again." };
    }
    cv = { name: file.name, mime: file.type || "application/octet-stream", bytes: Buffer.from(await file.arrayBuffer()) };
    cvName = file.name;
  }

  const existing = await getProfile(user.id);
  if (!cv && !existing?.cv_name && !answers.colleges?.length && !answers.past_companies?.length &&
    !answers.interests?.length && !answers.about) {
    return { error: "Add your CV, or tell us a little about yourself below." };
  }

  cvName ||= existing?.cv_name ?? "";
  // No new file: rebuild from the text of the CV uploaded earlier, with the new answers on top.
  if (!cv) cvText = existing?.profile?.cv_text ?? "";
  const profile = buildProfile(cvText, answers, user.fullName, cvName || "your CV");
  profile.cv_text = cvText.slice(0, 20000);
  if (cv && !profile.education.length && !profile.companies.length && !profile.skills.length) {
    profile.warning = "We couldn't read much from this CV. If it's a scanned image, add your college and companies below.";
  }
  await saveProfile(user.id, { answers, profile, cv });
  revalidatePath("/", "layout");
  return { ok: true };
}

/* ---------------------------------------------------------------- 3. drafts and sending */
/** Write AI cold emails for the given founders (skips anyone already in the pipeline). */
export async function createDrafts(founderIds: string[]) {
  const user = await requireUser();
  if (!(await getMatches(user.id))) redirect("/background");
  const existing = new Set((await listOutreach(user.id)).map((o) => o.founder_id));
  let first = "";
  for (const id of founderIds.slice(0, 10)) {
    first ||= id;
    if (existing.has(id)) continue;
    await generateForFounder(user, id);
  }
  revalidatePath("/", "layout");
  if (first) redirect(`/messages?id=${encodeURIComponent(first)}`);
}

/** Draft today's best matches: the top N people not yet in the pipeline. */
export async function draftTopMatches(n = 5) {
  const user = await requireUser();
  const m = await getMatches(user.id);
  if (!m) redirect("/background");
  const taken = new Set((await listOutreach(user.id)).map((o) => o.founder_id));
  const ids = m.matches.filter((x) => !taken.has(x.founder_id)).slice(0, n).map((x) => x.founder_id);
  await createDrafts(ids);
}

export async function saveDraft(founderId: string, d: { subject: string; body: string; to: string; jd?: string }) {
  const user = await requireUser();
  if (!(await getFounder(founderId))) throw new Error("Founder not found");
  await upsertDraft(user.id, founderId, {
    subject: d.subject.slice(0, 200), body: d.body.slice(0, 5000), to: d.to.slice(0, 200),
    jd: d.jd === undefined ? undefined : d.jd.slice(0, 8000),
  });
  revalidatePath("/messages");
  return { ok: true };
}

export type { SendResult };

/** Test send: always to the signed-in user's own address, with their CV attached. */
export async function sendTestEmail(founderId: string, d: { subject: string; body: string; to: string }): Promise<SendResult> {
  const user = await requireUser();
  const res = await sendTestForFounder(user, founderId, d);
  if (res.ok) revalidatePath("/", "layout");
  return res;
}

/* ---------------------------------------------------------------- 4. pipeline */
export async function moveTo(founderId: string, status: OutreachStatus) {
  const user = await requireUser();
  await setStatus(user.id, founderId, status);
  revalidatePath("/", "layout");
}

export async function updateNextStep(founderId: string, nextStep: string, due: string) {
  const user = await requireUser();
  const dueAt = /^\d{4}-\d{2}-\d{2}$/.test(due) ? `${due}T09:00:00+05:30` : null;
  await setNextStep(user.id, founderId, nextStep, dueAt);
  revalidatePath("/pipeline");
}

export async function removeFromPipeline(founderId: string) {
  const user = await requireUser();
  await deleteOutreach(user.id, founderId);
  revalidatePath("/", "layout");
}
