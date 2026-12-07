import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import type { EmailLabel } from "@/lib/types";

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(" ");
}

/* ---------------------------------------------------------------- logo: two circles, the overlap is the point */
export function Logo({ className, withWord = true }: { className?: string; withWord?: boolean }) {
  return (
    <span className={cx("inline-flex items-center gap-2 font-semibold tracking-[-0.03em] text-fg", className)}>
      <svg width="22" height="16" viewBox="0 0 22 16" aria-hidden="true">
        <circle cx="7" cy="8" r="6.25" fill="none" stroke="currentColor" strokeWidth="1.5" />
        <circle cx="15" cy="8" r="6.25" fill="none" stroke="currentColor" strokeWidth="1.5" />
        <path d="M11 3.2a6.25 6.25 0 0 1 0 9.6 6.25 6.25 0 0 1 0-9.6Z" fill="var(--color-accent)" />
      </svg>
      {withWord && <span className="text-[17px]">synQ</span>}
    </span>
  );
}

/* ---------------------------------------------------------------- buttons */
type Variant = "primary" | "secondary" | "ghost" | "accent";
type Size = "sm" | "md" | "lg";

const base =
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full font-medium transition-[background,border-color,color,transform] duration-150 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50";
const variants: Record<Variant, string> = {
  primary: "bg-fg text-bg hover:bg-white",
  accent: "bg-accent text-[#1a0a03] hover:bg-accent-2",
  secondary: "border border-line-2 bg-panel-2 text-fg hover:border-[#3a3a42] hover:bg-hover",
  ghost: "text-fg-2 hover:bg-hover hover:text-fg",
};
const sizes: Record<Size, string> = {
  sm: "h-8 px-3 text-[13px]",
  md: "h-9 px-4 text-[13.5px]",
  lg: "h-11 px-5 text-[15px]",
};

export function buttonClass(variant: Variant = "secondary", size: Size = "md", className?: string) {
  return cx(base, variants[variant], sizes[size], className);
}

export function Button({ variant = "secondary", size = "md", className, ...rest }:
  ComponentProps<"button"> & { variant?: Variant; size?: Size }) {
  return <button className={buttonClass(variant, size, className)} {...rest} />;
}

export function LinkButton({ variant = "secondary", size = "md", className, ...rest }:
  ComponentProps<typeof Link> & { variant?: Variant; size?: Size }) {
  return <Link className={buttonClass(variant, size, className)} {...rest} />;
}

/* ---------------------------------------------------------------- avatar */
function hue(name: string) {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) % 360;
  return h;
}

export function initials(name: string) {
  const parts = name.replace(/^Dr\.?\s+/i, "").split(/\s+/).filter((p) => /^[A-Za-z]/.test(p));
  if (!parts.length) return "?";
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

export function Avatar({ name, size = 32, className }: { name: string; size?: number; className?: string }) {
  const h = hue(name);
  return (
    <span
      className={cx("inline-flex shrink-0 select-none items-center justify-center rounded-full font-medium", className)}
      style={{
        width: size, height: size, fontSize: Math.round(size * 0.36),
        background: `hsl(${h} 30% 15%)`, color: `hsl(${h} 70% 78%)`, boxShadow: `inset 0 0 0 1px hsl(${h} 28% 24%)`,
      }}
      aria-hidden="true"
    >
      {initials(name)}
    </span>
  );
}

/* ---------------------------------------------------------------- badges and pills */
export function Badge({ children, className, tone = "default" }:
  { children: ReactNode; className?: string; tone?: "default" | "accent" | "ok" | "warn" }) {
  const tones = {
    default: "border-line-2 bg-panel-2 text-fg-2",
    accent: "border-accent/30 bg-accent/10 text-accent-2",
    ok: "border-ok/25 bg-ok/10 text-ok",
    warn: "border-warn/25 bg-warn/10 text-warn",
  };
  return (
    <span className={cx("inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[12px] leading-5", tones[tone], className)}>
      {children}
    </span>
  );
}

const EMAIL_UI: Record<EmailLabel, { text: string; dot: string; cls: string; title: string }> = {
  verified: { text: "Verified", dot: "bg-ok", cls: "text-ok", title: "Published by the company, or confirmed by a mailbox check" },
  likely: { text: "Likely", dot: "bg-warn", cls: "text-warn", title: "Written in the company's own email format, not checked yet" },
  guess: { text: "Best guess", dot: "bg-fg-4", cls: "text-fg-3", title: "The most common format at a startup this size" },
  none: { text: "No email", dot: "bg-fg-4", cls: "text-fg-4", title: "No address found" },
};

export function EmailPill({ label, className }: { label: EmailLabel; className?: string }) {
  const u = EMAIL_UI[label];
  return (
    <span title={u.title} className={cx("inline-flex items-center gap-1.5 whitespace-nowrap text-[12.5px]", u.cls, className)}>
      <span className={cx("h-1.5 w-1.5 rounded-full", u.dot)} />
      {u.text}
    </span>
  );
}

export function Kicker({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={cx("font-mono text-[11.5px] uppercase tracking-[0.08em] text-fg-3", className)}>{children}</span>;
}

export function PageHeader({ title, sub, actions }: { title: string; sub?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-[26px] font-semibold leading-tight tracking-[-0.035em]">{title}</h1>
        {sub && <p className="mt-1 text-[14px] text-fg-3">{sub}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function EmptyState({ title, body, action }: { title: string; body: string; action?: ReactNode }) {
  return (
    <div className="card flex flex-col items-center px-6 py-14 text-center">
      <div className="mb-4 rounded-full border border-line-2 p-3 text-fg-3"><Logo withWord={false} /></div>
      <h3 className="text-[16px] font-semibold tracking-[-0.02em]">{title}</h3>
      <p className="mt-1.5 max-w-sm text-[13.5px] text-fg-3">{body}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function domainOf(url?: string | null) {
  if (!url) return "";
  try {
    return new URL(url.startsWith("http") ? url : `https://${url}`).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

export function timeAgo(iso?: string | null) {
  if (!iso) return "";
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

export function shortDate(iso?: string | null) {
  if (!iso) return "";
  return new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
}

/** Evidence sentence to quote, or null when the fact was researched by hand ("Curated: ..."). */
export function quoteOf(evidence?: string | null) {
  if (!evidence || /^curated:/i.test(evidence) || /^you said:/i.test(evidence)) return null;
  return evidence;
}

export function isCurated(evidence?: string | null) {
  return !!evidence && /^curated:/i.test(evidence);
}
