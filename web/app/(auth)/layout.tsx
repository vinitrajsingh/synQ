import Link from "next/link";
import { AuthShowcase } from "@/components/auth-showcase";
import { Logo } from "@/components/ui";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
      {/* form */}
      <div className="flex min-h-dvh flex-col px-6 sm:px-10 lg:px-14">
        <header className="flex h-20 items-center">
          <Link href="/" aria-label="synQ home"><Logo /></Link>
        </header>
        <main className="flex flex-1 items-center justify-center py-10">
          <div className="w-full max-w-[380px] animate-rise">{children}</div>
        </main>
        <footer className="flex flex-wrap items-center justify-between gap-2 pb-8 text-[12.5px] text-fg-4">
          <span>Public sources only. Nothing is sent to founders without you.</span>
          <span className="font-mono text-[11.5px]">© 2026 synQ</span>
        </footer>
      </div>

      {/* product showcase */}
      <aside className="hidden p-3 lg:block" aria-hidden="true">
        <div className="sticky top-3 h-[calc(100dvh-1.5rem)]">
          <AuthShowcase />
        </div>
      </aside>
    </div>
  );
}
