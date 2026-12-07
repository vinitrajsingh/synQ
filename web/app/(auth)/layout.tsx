import Link from "next/link";
import { Logo } from "@/components/ui";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative flex min-h-dvh flex-col">
      <div className="grid-bg pointer-events-none absolute inset-0 [mask-image:radial-gradient(ellipse_at_top,black,transparent_65%)]" />
      <header className="relative mx-auto flex h-16 w-full max-w-[1180px] items-center px-5 sm:px-8">
        <Link href="/" aria-label="synQ home"><Logo /></Link>
      </header>
      <main className="relative flex flex-1 items-start justify-center px-5 pb-16 pt-10 sm:pt-16">
        <div className="w-full max-w-[380px] animate-rise">{children}</div>
      </main>
      <footer className="relative pb-8 text-center text-[12.5px] text-fg-4">
        Public sources only. Nothing is sent to founders without you.
      </footer>
    </div>
  );
}
