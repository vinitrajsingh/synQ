import Link from "next/link";
import { AuthShowcase } from "@/components/auth-showcase";
import { Logo } from "@/components/ui";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh">
      {/* form */}
      <div className="flex min-h-dvh min-w-0 flex-1 flex-col px-6 sm:px-10 lg:px-14">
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

      {/* photo: full height, edge to edge, a little under half the screen */}
      <aside className="sticky top-0 hidden h-dvh shrink-0 lg:block lg:w-[46vw] lg:max-w-[960px]" aria-hidden="true">
        <AuthShowcase />
      </aside>
    </div>
  );
}
