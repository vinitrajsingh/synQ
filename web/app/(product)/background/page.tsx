import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { getProfile } from "@/lib/data";
import { SECTORS } from "@/lib/gazetteer";
import type { Fact } from "@/lib/types";
import { BackgroundForm } from "@/components/background-form";
import { Badge, PageHeader } from "@/components/ui";
import { IconArrowRight } from "@/components/icons";

export const metadata: Metadata = { title: "Your background" };

function FactRow({ label, facts, empty }: { label: string; facts: Fact[]; empty: string }) {
  return (
    <div className="grid grid-cols-[96px_1fr] gap-3 px-5 py-3.5">
      <dt className="pt-1 text-[12.5px] text-fg-3">{label}</dt>
      <dd className="flex flex-wrap gap-1.5">
        {facts.length ? facts.map((f) => (
          <span key={f.value} title={f.evidence ? `From: "${f.evidence}"` : undefined}>
            <Badge className="cursor-help">{f.value}</Badge>
          </span>
        )) : <span className="pt-0.5 text-[13px] text-fg-4">{empty}</span>}
      </dd>
    </div>
  );
}

function TextRow({ label, value }: { label: string; value?: string | null }) {
  return (
    <div className="grid grid-cols-[96px_1fr] gap-3 px-5 py-3.5">
      <dt className="text-[12.5px] text-fg-3">{label}</dt>
      <dd className="text-[13.5px]">{value || <span className="text-fg-4">Not set</span>}</dd>
    </div>
  );
}

export default async function BackgroundPage() {
  const user = await requireUser();
  const row = await getProfile(user.id);
  const p = row?.profile;

  return (
    <>
      <PageHeader
        title={p ? "Your background" : `Welcome, ${user.fullName.split(" ")[0]}. Start with you.`}
        sub="This is what we match on. Hover any fact to see the line we read it from."
        actions={p ? (
          <Link href="/people" className="inline-flex items-center gap-1.5 text-[13.5px] text-fg-2 hover:text-fg">
            See your people <IconArrowRight size={14} />
          </Link>
        ) : undefined}
      />
      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_360px]">
        <BackgroundForm answers={row?.answers ?? {}} cvName={row?.cv_name ?? null} hadProfile={!!p} sectors={SECTORS} />

        <aside className="lg:sticky lg:top-8 lg:self-start">
          <div className="card overflow-hidden">
            <div className="border-b border-line px-5 py-4">
              <p className="text-[14px] font-semibold tracking-[-0.02em]">What we read</p>
              <p className="mt-0.5 text-[12.5px] text-fg-3">
                {p ? `From ${row?.cv_name ?? "your answers"} and your answers.` : "Upload your CV to fill this in."}
              </p>
            </div>
            {p?.warning && <p className="border-b border-line bg-warn/10 px-5 py-3 text-[12.5px] text-warn">{p.warning}</p>}
            <dl className="divide-y divide-line">
              <FactRow label="Education" facts={p?.education ?? []} empty="Nothing yet" />
              <FactRow label="Experience" facts={p?.companies ?? []} empty="Nothing yet" />
              <FactRow label="Skills" facts={(p?.skills ?? []).slice(0, 12)} empty="Nothing yet" />
              <FactRow label="Sectors" facts={p?.sectors ?? []} empty="Pick a few on the left" />
              <TextRow label="Grew up" value={p?.hometown} />
              <TextRow label="Lives in" value={p?.current_city} />
              <TextRow label="Interests" value={p?.interests?.join(", ")} />
            </dl>
          </div>
          <p className="mt-3 px-1 text-[12px] leading-relaxed text-fg-4">
            Your CV stays private. It is used to match you with founders and is attached only to test emails sent to you.
          </p>
        </aside>
      </div>
    </>
  );
}
