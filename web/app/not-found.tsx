import { LinkButton, Logo } from "@/components/ui";

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center px-6 text-center">
      <Logo withWord={false} />
      <h1 className="mt-6 text-[28px] font-semibold tracking-[-0.04em]">This page doesn&apos;t exist.</h1>
      <p className="mt-2 text-[14px] text-fg-3">The link may be old, or the founder may have been removed.</p>
      <LinkButton href="/" variant="secondary" className="mt-8">Back home</LinkButton>
    </div>
  );
}
