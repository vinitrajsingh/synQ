import Link from "next/link";
import { Instrument_Serif } from "next/font/google";
import seed from "@/data/seed.json";
import {
  DossierCard, DraftPreview, EvidenceList, PeoplePreview, PipelinePreview, ReadPreview, StepCard, STEP_ICONS,
} from "@/components/landing";
import { IconArrowRight, IconPipeline, IconShield, IconLink, IconMail } from "@/components/icons";
import { Kicker, LinkButton, Logo } from "@/components/ui";
import { ClosingScene } from "@/components/closing-scene";

// Display serif for the closing headline only (self-hosted by next/font at build time).
const serif = Instrument_Serif({ subsets: ["latin"], weight: "400", style: ["italic"], display: "swap" });

const verified = seed.founders.filter((f) => ["published", "verified", "manual"].includes(f.email?.status ?? "")).length;
const STATS = [
  { k: String(seed.startups.length), v: "Indian startups" },
  { k: String(seed.founders.length), v: "founders, each with sources" },
  { k: String(verified), v: "verified founder emails" },
  { k: "0", v: "emails sent without you" },
];

const LADDER = [
  { label: "Published", score: "0.95", body: "The startup lists the founder's own address on its site, in security.txt or in its DNS." },
  { label: "Verified", score: "0.90", body: "A mailbox check confirmed the address exists, on a domain that doesn't accept everything." },
  { label: "Likely", score: "0.55 to 0.80", body: "Written in the company's own format, learned from other addresses it publishes." },
  { label: "Best guess", score: "0.40 to 0.45", body: "The most common format for a team that size. Clearly marked, never dressed up." },
];

const FAQ = [
  {
    q: "Does synQ email founders for me?",
    a: "No. In this version every send is a test that goes to your own inbox, with the founder's address in the subject line. You stay in control of what actually goes out.",
  },
  {
    q: "Where does the founder data come from?",
    a: "Startups' own websites, public DNS records, Wikidata and press coverage, plus founders researched by hand. Every fact links to the page it came from. We never scrape LinkedIn and we respect every site's robots.txt.",
  },
  {
    q: "How accurate are the email addresses?",
    a: "Each address carries a status and a confidence score. Verified means the company published it or a mailbox check confirmed it. Anything less is labelled honestly, with alternatives shown.",
  },
  {
    q: "What happens to my CV?",
    a: "We read it to find what you share with founders, and attach it to your test emails. It isn't shown to anyone else.",
  },
  {
    q: "Who is this for?",
    a: "Students and early-career people who want to work at Indian startups and would rather write ten thoughtful emails than a hundred generic ones.",
  },
];

export default function Landing() {
  return (
    <div className="min-h-dvh overflow-x-clip">
      {/* nav */}
      <header className="sticky top-0 z-40 border-b border-line/70 bg-bg/80 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[1180px] items-center justify-between px-5 sm:px-8">
          <Link href="/" aria-label="synQ home"><Logo /></Link>
          <nav className="hidden items-center gap-7 text-[13.5px] text-fg-2 md:flex">
            <a href="#how" className="transition-colors hover:text-fg">How it works</a>
            <a href="#trust" className="transition-colors hover:text-fg">Email accuracy</a>
            <a href="#faq" className="transition-colors hover:text-fg">FAQ</a>
          </nav>
          <div className="flex items-center gap-2">
            <LinkButton href="/login" variant="ghost" size="sm">Log in</LinkButton>
            <LinkButton href="/signup" variant="primary" size="sm">Get started</LinkButton>
          </div>
        </div>
      </header>

      {/* hero */}
      <section className="relative">
        <div className="grid-bg pointer-events-none absolute inset-0 [mask-image:linear-gradient(to_bottom,black,transparent_75%)]" />
        <div className="relative mx-auto grid max-w-[1180px] items-center gap-14 px-5 pb-20 pt-16 sm:px-8 md:pt-24 lg:grid-cols-[1.2fr_0.8fr]">
          <div className="animate-rise">
            <Link href="/signup" className="group mb-7 inline-flex items-center gap-2 rounded-full border border-line-2 bg-panel/80 py-1 pl-1.5 pr-3 text-[12.5px] text-fg-2 transition-colors hover:border-[#3a3a42]">
              <span className="rounded-full bg-accent/15 px-2 py-0.5 font-medium text-accent-2">New</span>
              {seed.founders.length} founders across {new Set(seed.founders.map((f) => f.startup_id)).size} startups
              <IconArrowRight size={13} className="transition-transform group-hover:translate-x-0.5" />
            </Link>
            <h1 className="text-[46px] font-semibold leading-[0.98] tracking-[-0.05em] sm:text-[60px] lg:text-[66px]">
              Find founders you share ground with.
              <span className="block text-fg-4">Write like a person.</span>
            </h1>
            <p className="mt-7 max-w-[540px] text-[17px] leading-relaxed text-fg-2">
              synQ reads your CV, ranks Indian startup founders by what you actually have in common, and drafts a
              short first email built only from facts it can show you.
            </p>
            <div className="mt-9 flex flex-wrap items-center gap-3">
              <LinkButton href="/signup" variant="primary" size="lg">
                Get started <IconArrowRight size={16} />
              </LinkButton>
              <LinkButton href="#how" variant="secondary" size="lg">See how it works</LinkButton>
            </div>
            <p className="mt-6 text-[13px] text-fg-3">Free. Takes two minutes. Nothing is sent without you.</p>
          </div>
          <div className="animate-rise [animation-delay:120ms]">
            <DossierCard />
          </div>
        </div>
      </section>

      {/* stats */}
      <section className="border-y border-line bg-panel/40">
        <div className="mx-auto grid max-w-[1180px] grid-cols-2 px-5 sm:px-8 md:grid-cols-4">
          {STATS.map((s, i) => (
            <div key={s.v} className={`py-8 ${i % 2 ? "pl-6" : ""} ${i > 0 ? "md:border-l md:border-line md:pl-8" : ""}`}>
              <p className="text-[34px] font-semibold tracking-[-0.04em]">{s.k}</p>
              <p className="mt-1 text-[13.5px] text-fg-3">{s.v}</p>
            </div>
          ))}
        </div>
      </section>

      {/* product */}
      <section className="mx-auto max-w-[1180px] px-5 py-24 sm:px-8">
        <div className="max-w-2xl">
          <span className="eyebrow">The idea</span>
          <h2 className="mt-4 text-[36px] font-semibold leading-[1.05] tracking-[-0.04em] sm:text-[46px]">
            Shared background gets replies.
            <span className="block text-fg-4">Generic emails get archived.</span>
          </h2>
          <p className="mt-5 text-[16px] leading-relaxed text-fg-2">
            A founder who went to your college, worked where you worked or grew up in your city is far more likely
            to answer. synQ finds those people and tells you exactly why each one is on your list.
          </p>
        </div>
        <div className="mt-12"><PeoplePreview /></div>
      </section>

      {/* how it works */}
      <section id="how" className="scroll-mt-20 border-t border-line">
        <div className="mx-auto max-w-[1180px] px-5 py-24 sm:px-8">
          <span className="eyebrow">How it works</span>
          <h2 className="mt-4 max-w-2xl text-[36px] font-semibold leading-[1.05] tracking-[-0.04em] sm:text-[46px]">
            From CV to coffee chat in four steps.
          </h2>
          <div className="mt-12 grid gap-4 md:grid-cols-2">
            <StepCard n="01" icon={STEP_ICONS.user} title="Add your background"
              body="Drop your CV and answer a few quick questions. We show you exactly what we read, line by line.">
              <ReadPreview />
            </StepCard>
            <StepCard n="02" icon={STEP_ICONS.people} title="See who you share ground with"
              body="Founders ranked by shared college, past company, hometown and interests, with a reason behind every point.">
              <div className="space-y-2 text-[13px]">
                {["You both studied at IIT Roorkee", "You both worked at Flipkart", "Your work on LLM agents lines up"].map((t) => (
                  <p key={t} className="flex items-center gap-2 text-fg-2"><span className="h-1.5 w-1.5 rounded-full bg-accent" />{t}</p>
                ))}
              </div>
            </StepCard>
            <StepCard n="03" icon={STEP_ICONS.mail} title="Review, then send"
              body="Each draft is built from facts with sources. Edit it, attach your CV and test-send it to yourself first.">
              <DraftPreview />
            </StepCard>
            <StepCard n="04" icon={<IconPipeline size={16} />} title="Track every conversation"
              body="Everyone you write to moves from contacted to replied to meeting set, with the next step and when it's due.">
              <PipelinePreview />
            </StepCard>
          </div>
        </div>
      </section>

      {/* evidence */}
      <section className="border-t border-line">
        <div className="mx-auto grid max-w-[1180px] items-center gap-12 px-5 py-24 sm:px-8 lg:grid-cols-2">
          <div>
            <span className="eyebrow">No made-up common ground</span>
            <h2 className="mt-4 text-[36px] font-semibold leading-[1.05] tracking-[-0.04em] sm:text-[46px]">
              Every line has a source.
            </h2>
            <p className="mt-5 max-w-md text-[16px] leading-relaxed text-fg-2">
              An email that claims a shared college the founder never attended is worse than no email. synQ only uses
              facts it can quote, and shows you the sentence and the page it came from.
            </p>
            <ul className="mt-8 space-y-3 text-[14px] text-fg-2">
              <li className="flex items-center gap-3"><IconLink size={16} className="text-fg-3" />Each fact links to the page it came from</li>
              <li className="flex items-center gap-3"><IconMail size={16} className="text-fg-3" />Drafts are written only from those facts</li>
              <li className="flex items-center gap-3"><IconShield size={16} className="text-fg-3" />Public sources only, robots.txt respected</li>
            </ul>
          </div>
          <EvidenceList />
        </div>
      </section>

      {/* email trust */}
      <section id="trust" className="scroll-mt-20 border-t border-line bg-panel/30">
        <div className="mx-auto max-w-[1180px] px-5 py-24 sm:px-8">
          <div className="grid gap-12 lg:grid-cols-[0.9fr_1.1fr]">
            <div>
              <span className="eyebrow">Email accuracy</span>
              <h2 className="mt-4 text-[36px] font-semibold leading-[1.05] tracking-[-0.04em] sm:text-[46px]">
                Every address tells you how sure we are.
              </h2>
              <p className="mt-5 max-w-md text-[16px] leading-relaxed text-fg-2">
                We find the format each startup uses, then check the mailbox where we can. When we can&apos;t be sure,
                we say so, and show the alternatives.
              </p>
              <div className="mt-10 grid max-w-md grid-cols-2 gap-6">
                <div>
                  <p className="text-[32px] font-semibold tracking-[-0.04em]">76%</p>
                  <p className="mt-1 text-[13px] text-fg-3">of verified emails matched our first guess</p>
                </div>
                <div>
                  <p className="text-[32px] font-semibold tracking-[-0.04em]">23</p>
                  <p className="mt-1 text-[13px] text-fg-3">wrong guesses caught before they could bounce</p>
                </div>
              </div>
            </div>
            <div className="card divide-y divide-line">
              {LADDER.map((l, i) => (
                <div key={l.label} className="flex gap-5 p-5">
                  <span className="mt-0.5 font-mono text-[12px] text-fg-4">0{i + 1}</span>
                  <div className="flex-1">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <p className="text-[15px] font-medium">{l.label}</p>
                      <Kicker>{l.score}</Kicker>
                    </div>
                    <p className="mt-1 text-[13.5px] leading-relaxed text-fg-3">{l.body}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* faq */}
      <section id="faq" className="scroll-mt-20 border-t border-line">
        <div className="mx-auto grid max-w-[1180px] gap-12 px-5 py-24 sm:px-8 lg:grid-cols-[0.8fr_1.2fr]">
          <div>
            <span className="eyebrow">FAQ</span>
            <h2 className="mt-4 text-[36px] font-semibold leading-[1.05] tracking-[-0.04em] sm:text-[46px]">
              Fair questions.
            </h2>
          </div>
          <div className="divide-y divide-line border-y border-line">
            {FAQ.map((f) => (
              <details key={f.q} className="group py-5">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-6 text-[15.5px] font-medium">
                  {f.q}
                  <span className="text-fg-3 transition-transform group-open:rotate-45">
                    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 3v10M3 8h10" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>
                  </span>
                </summary>
                <p className="mt-3 max-w-xl text-[14.5px] leading-relaxed text-fg-3">{f.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <ClosingScene serifClass={serif.className} />
    </div>
  );
}
