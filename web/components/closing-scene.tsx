"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { IconArrowRight } from "./icons";
import { Logo, cx } from "./ui";

/**
 * Full-bleed closing scene: a looping sunrise over misty hills behind the final call to action and the footer.
 * The video (0.9 MB WebM, 3.3 MB MP4 fallback) is only fetched when the section is about to scroll into view;
 * until then, and for anyone who prefers reduced motion, the 30 KB poster image is shown.
 */
const REDUCED = "(prefers-reduced-motion: reduce)";
function subscribeReduced(cb: () => void) {
  const mq = window.matchMedia(REDUCED);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}

export function ClosingScene({ serifClass }: { serifClass: string }) {
  const section = useRef<HTMLElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [load, setLoad] = useState(false);
  const [playing, setPlaying] = useState(false);
  const reduced = useSyncExternalStore(subscribeReduced, () => window.matchMedia(REDUCED).matches, () => false);

  useEffect(() => {
    const el = section.current;
    if (!el) return;
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        setLoad(true);
        io.disconnect();
      }
    }, { rootMargin: "600px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    const v = video.current;
    if (!v || !load || reduced) return;
    v.load();
    v.play().catch(() => setPlaying(false));
  }, [load, reduced]);

  const toggle = () => {
    const v = video.current;
    if (!v) return;
    if (v.paused) v.play().catch(() => {});
    else v.pause();
  };

  return (
    <section ref={section} className="relative isolate flex min-h-[100svh] flex-col overflow-hidden" aria-label="Get started">
      {/* backdrop */}
      <div className="absolute inset-0 -z-10">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/video/hero-poster.webp" alt="" aria-hidden="true" loading="lazy" decoding="async" className="h-full w-full object-cover" />
        {!reduced && (
          <video
            ref={video}
            className={cx("absolute inset-0 h-full w-full object-cover transition-opacity duration-1000",
              playing ? "opacity-100" : "opacity-0")}
            muted
            loop
            playsInline
            preload="none"
            poster="/video/hero-poster.webp"
            aria-hidden="true"
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
          >
            {load && <source src="/video/hero-loop.webm" type="video/webm" />}
            {load && <source src="/video/hero-loop.mp4" type="video/mp4" />}
          </video>
        )}
        {/* blend into the page above, keep text readable, and ground the footer */}
        <div className="absolute inset-0 bg-[linear-gradient(to_bottom,var(--color-bg)_0%,rgb(9_9_11/0.55)_22%,rgb(9_9_11/0.15)_45%,rgb(9_9_11/0.35)_70%,rgb(9_9_11/0.92)_100%)]" />
      </div>

      {/* call to action */}
      <div className="flex flex-1 flex-col items-center justify-center px-6 pb-10 pt-40 text-center">
        <p className="text-[17px] text-white/85 sm:text-[19px]">Your next coffee chat</p>
        <h2 className={cx(serifClass, "mt-1 text-[56px] italic leading-[0.95] tracking-[-0.02em] text-white sm:text-[84px] lg:text-[104px]",
          "[text-shadow:0_2px_30px_rgba(0,0,0,0.35)]")}>
          starts with one email.
        </h2>
        <Link href="/signup"
          className="mt-10 inline-flex h-14 items-center gap-2 rounded-full bg-[#14110f]/90 px-8 text-[16px] font-medium text-white shadow-[0_10px_40px_-10px_rgba(0,0,0,0.7)] ring-1 ring-white/10 backdrop-blur transition-colors hover:bg-black">
          Find your people <IconArrowRight size={16} />
        </Link>
        <p className="mt-4 max-w-[260px] text-[13.5px] leading-snug text-white/75">
          Free to start. Every email is a test to you until you choose otherwise.
        </p>
      </div>

      {/* bottom band: story, footer, pause */}
      <div className="mx-auto w-full max-w-[1180px] px-5 pb-8 sm:px-8">
        <div className="flex flex-wrap items-end justify-between gap-8">
          <div className="max-w-[440px]">
            <p className="text-[17px] leading-relaxed text-white/90 [text-shadow:0_1px_20px_rgba(0,0,0,0.5)] sm:text-[19px]">
              Cold emails fail because they could be sent to anyone. We built synQ around the one thing a stranger
              can&apos;t fake: what you actually share.
            </p>
            <a href="#how"
              className="mt-6 inline-flex h-11 items-center rounded-full px-6 text-[14.5px] text-white ring-1 ring-white/40 backdrop-blur-sm transition-colors hover:bg-white/10">
              How it works
            </a>
          </div>
          {!reduced && (
            <button type="button" onClick={toggle} aria-label={playing ? "Pause background video" : "Play background video"}
              className="flex h-11 w-11 items-center justify-center rounded-full bg-black/30 text-white ring-1 ring-white/15 backdrop-blur transition-colors hover:bg-black/50">
              {playing ? (
                <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><rect x="3" y="2" width="2.5" height="10" rx="0.8" fill="currentColor" /><rect x="8.5" y="2" width="2.5" height="10" rx="0.8" fill="currentColor" /></svg>
              ) : (
                <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M4 2.5v9l7.5-4.5z" fill="currentColor" /></svg>
              )}
            </button>
          )}
        </div>

        <div className="mt-10 flex flex-wrap items-center justify-between gap-4 border-t border-white/15 pt-6 text-[13px] text-white/70">
          <div className="flex items-center gap-4">
            <Logo className="text-white" />
            <span className="hidden sm:inline">Built on public sources, each one cited.</span>
          </div>
          <nav className="flex flex-wrap items-center gap-x-5 gap-y-2 whitespace-nowrap" aria-label="Footer">
            <a href="#how" className="hover:text-white">How it works</a>
            <a href="#trust" className="hover:text-white">Email accuracy</a>
            <a href="#faq" className="hover:text-white">FAQ</a>
            <Link href="/login" className="hover:text-white">Log in</Link>
            <span className="font-mono text-[12px] text-white/50">© 2026 synQ</span>
          </nav>
        </div>
      </div>
    </section>
  );
}
