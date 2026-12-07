"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { logout } from "@/app/actions/auth";
import { IconDatabase, IconHome, IconLogout, IconMail, IconPeople, IconPipeline, IconUser } from "./icons";
import { Avatar, Logo, cx } from "./ui";

type Counts = { drafts: number; due: number; active: number };

const NAV = [
  { href: "/dashboard", label: "Dashboard", icon: IconHome },
  { href: "/people", label: "People", icon: IconPeople },
  { href: "/messages", label: "Messages", icon: IconMail, count: "drafts" as const },
  { href: "/pipeline", label: "Pipeline", icon: IconPipeline, count: "active" as const },
];
const SECONDARY = [
  { href: "/background", label: "Your background", icon: IconUser },
  { href: "/database", label: "Database", icon: IconDatabase },
];

export function Sidebar({ user, counts }: { user: { fullName: string; email: string }; counts: Counts }) {
  const path = usePathname();
  const item = (n: { href: string; label: string; icon: typeof IconHome; count?: keyof Counts }) => {
    const active = path === n.href || path.startsWith(`${n.href}/`);
    const c = n.count ? counts[n.count] : 0;
    return (
      <Link key={n.href} href={n.href} aria-current={active ? "page" : undefined}
        className={cx(
          "group flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-[13.5px] transition-colors",
          active ? "bg-hover text-fg" : "text-fg-2 hover:bg-panel-2 hover:text-fg",
        )}>
        <n.icon size={16} className={active ? "text-fg" : "text-fg-3 group-hover:text-fg-2"} />
        <span className="flex-1">{n.label}</span>
        {c > 0 && <span className="rounded-md bg-panel-2 px-1.5 font-mono text-[11px] text-fg-2">{c}</span>}
      </Link>
    );
  };

  return (
    <aside className="sticky top-0 hidden h-dvh w-[232px] shrink-0 flex-col border-r border-line bg-bg px-3 py-4 md:flex">
      <Link href="/dashboard" className="mb-6 px-2.5"><Logo /></Link>
      <nav className="space-y-0.5" aria-label="Main">{NAV.map(item)}</nav>
      <p className="mb-1.5 mt-6 px-2.5 text-[11.5px] text-fg-4">Workspace</p>
      <nav className="space-y-0.5" aria-label="Workspace">{SECONDARY.map(item)}</nav>

      {counts.due > 0 && (
        <Link href="/messages?view=followups"
          className="mt-6 rounded-xl border border-line bg-panel p-3 text-[12.5px] transition-colors hover:border-line-2">
          <p className="font-medium text-fg">{counts.due} follow-up{counts.due > 1 ? "s" : ""} due</p>
          <p className="mt-0.5 text-fg-3">A short, friendly nudge is often what gets the reply.</p>
        </Link>
      )}

      <div className="mt-auto border-t border-line pt-3">
        <div className="flex items-center gap-2.5 px-1.5">
          <Avatar name={user.fullName} size={30} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-medium">{user.fullName}</p>
            <p className="truncate text-[11.5px] text-fg-3">{user.email}</p>
          </div>
          <form action={logout}>
            <button type="submit" title="Log out" aria-label="Log out"
              className="rounded-md p-1.5 text-fg-3 transition-colors hover:bg-panel-2 hover:text-fg">
              <IconLogout size={15} />
            </button>
          </form>
        </div>
      </div>
    </aside>
  );
}

export function MobileNav() {
  const path = usePathname();
  return (
    <nav className="sticky top-0 z-30 flex items-center gap-1 overflow-x-auto border-b border-line bg-bg/90 px-3 py-2 backdrop-blur md:hidden">
      <Link href="/dashboard" className="mr-2 shrink-0"><Logo withWord={false} /></Link>
      {[...NAV, ...SECONDARY].map((n) => {
        const active = path === n.href || path.startsWith(`${n.href}/`);
        return (
          <Link key={n.href} href={n.href}
            className={cx("shrink-0 rounded-md px-2.5 py-1.5 text-[13px]", active ? "bg-hover text-fg" : "text-fg-3")}>
            {n.label}
          </Link>
        );
      })}
    </nav>
  );
}
