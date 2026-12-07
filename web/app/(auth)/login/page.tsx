import type { Metadata } from "next";
import { AuthForm } from "@/components/auth-form";

export const metadata: Metadata = { title: "Log in" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const next = (await searchParams).next;
  return (
    <>
      <h1 className="text-[28px] font-semibold tracking-[-0.04em]">Welcome back.</h1>
      <p className="mb-8 mt-1.5 text-[14px] text-fg-3">Log in to pick up where you left off.</p>
      <AuthForm mode="login" next={typeof next === "string" ? next : undefined} />
    </>
  );
}
