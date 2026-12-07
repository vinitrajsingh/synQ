import { serif } from "@/lib/fonts";
import { IconCheck, IconLink, IconMail, IconShield } from "./icons";
import { Avatar, EmailPill, cx } from "./ui";

/* Right-hand panel of the login and sign-up pages: product cards fanned over the sunrise still.
   People and startups shown are illustrative examples. */

function PeopleCard() {
  const rows = [
    { n: "Kabir Sethi", co: "Shipwise", why: "You both worked at Flipkart" },
    { n: "Meera Iyer", co: "Clinicly", why: "You're both from Jaipur" },
    { n: "Rohan Bhat", co: "Stackyard", why: "Your work on LLM agents lines up" },
  ];
  return (
    <div className="w-[260px] overflow-hidden rounded-2xl border border-white/10 bg-panel shadow-[0_30px_80px_-20px_rgba(0,0,0,0.85)]">
      <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
        <span className="text-[12.5px] font-semibold tracking-[-0.02em]">People</span>
        <span className="font-mono text-[10.5px] text-fg-3">ranked for you</span>
      </div>
      <ul className="divide-y divide-line">
        {rows.map((r, i) => (
          <li key={r.n} className="flex items-center gap-2.5 px-4 py-2.5">
            <span className="w-3 font-mono text-[10.5px] text-fg-4">{i + 2}</span>
            <Avatar name={r.n} size={24} />
            <span className="min-w-0">
              <span className="block truncate text-[12px] font-medium">{r.n} <span className="font-normal text-fg-3">· {r.co}</span></span>
              <span className="block truncate text-[11px] text-accent-2">{r.why}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function DossierMini() {
  return (
    <div className="w-[300px] overflow-hidden rounded-2xl border border-white/10 bg-panel shadow-[0_40px_100px_-20px_rgba(0,0,0,0.9)]">
      <div className="flex items-center gap-3 border-b border-line p-4">
        <Avatar name="Ananya Rao" size={40} />
        <div className="min-w-0">
          <p className="text-[14px] font-semibold tracking-[-0.02em]">Ananya Rao</p>
          <p className="truncate text-[11.5px] text-fg-3">Co-founder and CTO at Ledgerline</p>
        </div>
        <span className="ml-auto font-mono text-[10.5px] text-fg-3">#1</span>
      </div>
      <div className="space-y-2 p-4">
        <div className="rounded-xl border border-accent/25 bg-accent/[0.07] px-3 py-2.5">
          <p className="flex items-center gap-2 text-[12.5px] font-medium">
            <span className="h-1.5 w-1.5 rounded-full bg-accent" />You both studied at IIT Roorkee
          </p>
          <p className="mt-1 inline-flex items-center gap-1 font-mono text-[10px] text-fg-3"><IconLink size={10} />ledgerline.in/about</p>
        </div>
        <div className="rounded-xl border border-accent/25 bg-accent/[0.07] px-3 py-2.5">
          <p className="flex items-center gap-2 text-[12.5px] font-medium">
            <span className="h-1.5 w-1.5 rounded-full bg-accent" />You both worked at Razorpay
          </p>
          <p className="mt-1 inline-flex items-center gap-1 font-mono text-[10px] text-fg-3"><IconLink size={10} />ledgerline.in/team</p>
        </div>
      </div>
      <div className="flex items-center justify-between border-t border-line px-4 py-3">
        <span className="font-mono text-[11.5px]">ananya@ledgerline.in</span>
        <EmailPill label="verified" className="text-[11.5px]" />
      </div>
    </div>
  );
}

function DraftMini() {
  return (
    <div className="w-[260px] overflow-hidden rounded-2xl border border-white/10 bg-panel shadow-[0_30px_80px_-20px_rgba(0,0,0,0.85)]">
      <div className="border-b border-line px-4 py-2.5">
        <p className="text-[10.5px] text-fg-3">Subject</p>
        <p className="truncate text-[12.5px] font-medium">From IIT Roorkee, interested in Ledgerline</p>
      </div>
      <div className="space-y-2 px-4 py-3 text-[11.5px] leading-relaxed text-fg-2">
        <p className="text-fg">Hi Ananya,</p>
        <p>I noticed we both studied at IIT Roorkee, and we&apos;ve both worked at Razorpay, so I wanted to write to you directly.</p>
        <div className="space-y-1.5 pt-1">
          <div className="h-1.5 w-full rounded-full bg-line-2" />
          <div className="h-1.5 w-4/5 rounded-full bg-line-2" />
        </div>
      </div>
      <div className="flex items-center gap-1.5 border-t border-line px-4 py-2.5 text-[11px] text-fg-3">
        <IconShield size={12} className="text-accent" /> Test send goes to you
      </div>
    </div>
  );
}

function Chip({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <span className={cx("absolute inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-[#141417] px-3 py-1.5 text-[12px] text-fg shadow-[0_12px_30px_-8px_rgba(0,0,0,0.8)]", className)}>
      {children}
    </span>
  );
}

export function AuthShowcase() {
  return (
    <div className="relative isolate flex h-full flex-col overflow-hidden rounded-[28px] border border-white/[0.06]">
      {/* sunrise still from the landing page, darkened so the cards read clearly */}
      <div className="absolute inset-0 -z-10 bg-cover bg-center" style={{ backgroundImage: "url(/video/hero-poster.webp)" }} />
      <div className="absolute inset-0 -z-10 bg-[linear-gradient(to_bottom,rgb(9_9_11/0.82)_0%,rgb(9_9_11/0.35)_45%,rgb(9_9_11/0.55)_75%,rgb(9_9_11/0.92)_100%)]" />

      <div className="px-10 pt-14 text-center xl:px-16 2xl:pt-20">
        <p className="text-[26px] font-semibold leading-tight tracking-[-0.035em] text-white xl:text-[32px]">
          Write to founders you
        </p>
        <p className={cx(serif.className, "text-[40px] italic leading-none text-accent-2 xl:text-[52px]")}>
          share ground with.
        </p>
      </div>

      {/* fanned product cards */}
      <div className="flex flex-1 items-center justify-center px-6">
      <div className="relative h-[430px] w-full max-w-[640px]">
        <div className="absolute left-[4%] top-[70px] -rotate-[7deg] xl:left-[6%]"><PeopleCard /></div>
        <div className="absolute right-[4%] top-[90px] rotate-[7deg] xl:right-[6%]"><DraftMini /></div>
        <div className="absolute left-1/2 top-[20px] -translate-x-1/2"><DossierMini /></div>

        <Chip className="left-[18%] top-0 -rotate-[4deg]"><span className="h-1.5 w-1.5 rounded-full bg-accent" />3 things in common</Chip>
        <Chip className="right-[14%] top-[34px] rotate-[5deg]"><IconCheck size={13} className="text-ok" />Mailbox verified</Chip>
        <Chip className="bottom-[8px] left-[34%] rotate-[3deg]"><IconMail size={13} className="text-fg-2" />Replied in 2 days</Chip>
      </div>
      </div>

      <p className="px-10 pb-8 text-center text-[12.5px] text-white/60">
        Example profile. Every fact in synQ links to the page it came from.
      </p>
    </div>
  );
}
