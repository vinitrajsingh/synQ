import { Avatar, Badge, EmailPill, Kicker, Logo, cx } from "./ui";
import { IconArrowRight, IconCheck, IconLink, IconMail, IconPaperclip, IconSearch, IconShield, IconUser } from "./icons";

/* Product vignettes for the landing page. All people and startups here are illustrative examples. */

function SourceTag({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1 font-mono text-[11px] text-fg-3">
      <IconLink size={11} />
      {children}
    </span>
  );
}

export function DossierCard() {
  const rows = [
    { label: "Studied", value: "IIT Roorkee", note: "You both studied here", src: "ledgerline.in/about", hl: true },
    { label: "Worked at", value: "Razorpay", note: "Previously led payments infra at Razorpay", src: "ledgerline.in/team" },
    { label: "Into", value: "Competitive chess", note: "Mentioned in a founder interview", src: "yourstory.com" },
  ];
  return (
    <div className="card relative overflow-hidden shadow-[0_30px_80px_-30px_rgba(0,0,0,0.8)]">
      <div className="flex items-start gap-3 border-b border-line p-5">
        <Avatar name="Ananya Rao" size={44} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <p className="text-[16px] font-semibold tracking-[-0.02em]">Ananya Rao</p>
            <span className="rounded-full border border-line-2 px-1.5 font-mono text-[10px] uppercase tracking-wider text-fg-4">
              Example
            </span>
          </div>
          <p className="text-[13px] text-fg-2">Co-founder and CTO at Ledgerline</p>
          <p className="text-[12.5px] text-fg-3">Bengaluru · Fintech · 24 people</p>
        </div>
        <span className="font-mono text-[11px] text-fg-3">#1</span>
      </div>
      <dl className="divide-y divide-line">
        {rows.map((r) => (
          <div key={r.label} className="grid grid-cols-[92px_1fr] gap-3 px-5 py-3.5">
            <dt className="pt-0.5 text-[12.5px] text-fg-3">{r.label}</dt>
            <dd>
              <p className="flex items-center gap-2 text-[14px]">
                {r.value}
                {r.hl && <span className="h-1.5 w-1.5 rounded-full bg-accent" title="Shared with you" />}
              </p>
              <p className="mt-0.5 text-[12.5px] text-fg-3">{r.note}</p>
              <div className="mt-1"><SourceTag>{r.src}</SourceTag></div>
            </dd>
          </div>
        ))}
        <div className="grid grid-cols-[92px_1fr] gap-3 px-5 py-3.5">
          <dt className="pt-0.5 text-[12.5px] text-fg-3">Email</dt>
          <dd className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono text-[13px]">ananya@ledgerline.in</span>
            <EmailPill label="verified" />
          </dd>
        </div>
      </dl>
      <div className="flex items-center justify-between border-t border-line bg-panel-2/60 px-5 py-3">
        <span className="text-[12.5px] text-fg-3">3 things in common</span>
        <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-fg">
          Draft email <IconArrowRight size={14} />
        </span>
      </div>
    </div>
  );
}

const PEOPLE = [
  { n: 1, name: "Ananya Rao", role: "CTO", co: "Ledgerline", why: "You both studied at IIT Roorkee", email: "verified" as const },
  { n: 2, name: "Kabir Sethi", role: "CEO", co: "Shipwise", why: "You both worked at Flipkart", email: "verified" as const },
  { n: 3, name: "Meera Iyer", role: "Co-founder", co: "Clinicly", why: "You're both from Jaipur", email: "likely" as const },
  { n: 4, name: "Rohan Bhat", role: "CTO", co: "Stackyard", why: "Your work on LLM agents lines up", email: "verified" as const },
  { n: 5, name: "Tara Nair", role: "CEO", co: "Kitabi", why: "Fellow IIT alum (IIT Madras)", email: "guess" as const },
];

export function PeoplePreview() {
  return (
    <div className="card overflow-hidden shadow-[0_40px_120px_-40px_rgba(0,0,0,0.9)]">
      <div className="flex items-center justify-between border-b border-line px-4 py-3">
        <div className="flex items-center gap-3">
          <span className="text-[14px] font-semibold tracking-[-0.02em]">People</span>
          <span className="text-[12.5px] text-fg-3">134 ranked for you</span>
        </div>
        <div className="hidden items-center gap-2 rounded-full border border-line-2 bg-panel-2 px-3 py-1.5 text-[12.5px] text-fg-4 sm:flex">
          <IconSearch size={13} /> Search founders, startups, colleges
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-left text-[13px]">
          <thead>
            <tr className="border-b border-line text-[12px] text-fg-3">
              <th className="w-12 px-4 py-2.5 font-medium">Rank</th>
              <th className="px-2 py-2.5 font-medium">Person</th>
              <th className="px-2 py-2.5 font-medium">Startup</th>
              <th className="px-2 py-2.5 font-medium">Connection</th>
              <th className="px-4 py-2.5 text-right font-medium">Email</th>
            </tr>
          </thead>
          <tbody>
            {PEOPLE.map((p) => (
              <tr key={p.n} className="border-b border-line last:border-0">
                <td className="px-4 py-3 font-mono text-fg-3">{p.n}</td>
                <td className="px-2 py-3">
                  <span className="flex items-center gap-2.5">
                    <Avatar name={p.name} size={26} />
                    <span className="font-medium">{p.name}</span>
                    <span className="text-fg-3">{p.role}</span>
                  </span>
                </td>
                <td className="px-2 py-3 text-fg-2">{p.co}</td>
                <td className="px-2 py-3 text-fg-2">{p.why}</td>
                <td className="px-4 py-3 text-right"><EmailPill label={p.email} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function DraftPreview() {
  return (
    <div className="card overflow-hidden">
      <div className="border-b border-line px-5 py-3">
        <p className="text-[11.5px] text-fg-3">Subject</p>
        <p className="text-[14px] font-medium">From IIT Roorkee, interested in Ledgerline</p>
      </div>
      <div className="space-y-3 px-5 py-4 text-[13.5px] leading-relaxed text-fg-2">
        <p className="text-fg">Hi Ananya,</p>
        <p>
          I noticed <mark className="rounded bg-accent/12 px-1 text-accent-2">we both studied at IIT Roorkee</mark>,
          and <mark className="rounded bg-accent/12 px-1 text-accent-2">we&apos;ve both worked at Razorpay</mark>, so I
          wanted to write to you directly.
        </p>
        <p>Would you be open to a 15-minute call in the next week or two?</p>
      </div>
      <div className="flex items-center justify-between border-t border-line px-5 py-3">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-line-2 px-2.5 py-1 text-[12px] text-fg-2">
          <IconPaperclip size={13} /> resume.pdf
        </span>
        <span className="inline-flex items-center gap-1.5 text-[12.5px] text-fg-3">
          <IconShield size={14} /> Test send goes to you
        </span>
      </div>
    </div>
  );
}

export function PipelinePreview() {
  const cols = [
    { t: "Contacted", c: 6, people: ["Kabir Sethi", "Rohan Bhat"] },
    { t: "Replied", c: 2, people: ["Ananya Rao"] },
    { t: "Meeting set", c: 1, people: ["Meera Iyer"] },
  ];
  return (
    <div className="grid grid-cols-3 gap-2">
      {cols.map((col) => (
        <div key={col.t} className="rounded-xl border border-line bg-panel p-2.5">
          <div className="mb-2 flex items-center justify-between px-1">
            <span className="text-[12px] font-medium">{col.t}</span>
            <span className="font-mono text-[11px] text-fg-3">{col.c}</span>
          </div>
          <div className="space-y-1.5">
            {col.people.map((p) => (
              <div key={p} className="flex items-center gap-2 rounded-lg border border-line bg-panel-2 px-2 py-2">
                <Avatar name={p} size={20} />
                <span className="truncate text-[12px]">{p}</span>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

export function StepCard({ n, icon, title, body, children, className }:
  { n: string; icon: React.ReactNode; title: string; body: string; children?: React.ReactNode; className?: string }) {
  return (
    <div className={cx("card flex flex-col overflow-hidden", className)}>
      <div className="p-6">
        <div className="mb-5 flex items-center justify-between">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-line-2 bg-panel-2 text-fg-2">
            {icon}
          </span>
          <Kicker>{n}</Kicker>
        </div>
        <h3 className="text-[18px] font-semibold tracking-[-0.025em]">{title}</h3>
        <p className="mt-1.5 text-[14px] leading-relaxed text-fg-3">{body}</p>
      </div>
      {children && <div className="mt-auto border-t border-line bg-bg/40 p-4">{children}</div>}
    </div>
  );
}

export function ReadPreview() {
  const rows = [
    ["Education", ["IIT Roorkee"]],
    ["Experience", ["Razorpay", "Flipkart"]],
    ["Skills", ["Python", "React", "LLM agents"]],
  ] as const;
  return (
    <div className="space-y-2.5">
      {rows.map(([k, vals]) => (
        <div key={k} className="flex items-center gap-3">
          <span className="w-20 text-[12px] text-fg-3">{k}</span>
          <div className="flex flex-wrap gap-1.5">
            {vals.map((v) => <Badge key={v}>{v}</Badge>)}
          </div>
        </div>
      ))}
    </div>
  );
}

export function EvidenceList() {
  const items = [
    { reason: "You both studied at IIT Roorkee", quote: "Ananya studied computer science at IIT Roorkee before moving to Bengaluru.", src: "ledgerline.in/about" },
    { reason: "You both worked at Razorpay", quote: "Previously, she spent four years on Razorpay's payments team.", src: "ledgerline.in/team" },
    { reason: "Their email is verified", quote: "Mailbox confirmed by a deliverability check. Domain is not catch-all.", src: "mailbox check" },
  ];
  return (
    <div className="card divide-y divide-line">
      {items.map((it) => (
        <div key={it.reason} className="p-5">
          <p className="flex items-center gap-2 text-[14.5px] font-medium">
            <span className="flex h-4 w-4 items-center justify-center rounded-full bg-accent/15 text-accent"><IconCheck size={11} /></span>
            {it.reason}
          </p>
          <blockquote className="mt-2 border-l-2 border-line-2 pl-3 text-[13.5px] leading-relaxed text-fg-3">
            &ldquo;{it.quote}&rdquo;
          </blockquote>
          <div className="mt-2"><SourceTag>{it.src}</SourceTag></div>
        </div>
      ))}
    </div>
  );
}

export const STEP_ICONS = { user: <IconUser size={16} />, people: <IconSearch size={16} />, mail: <IconMail size={16} /> };

export function FooterLogo() {
  return <Logo />;
}
