import type { Metadata } from "next";
import { AuthForm } from "@/components/auth-form";

export const metadata: Metadata = { title: "Create your account" };

export default function SignupPage() {
  return (
    <>
      <h1 className="text-[28px] font-semibold tracking-[-0.04em]">Create your account.</h1>
      <p className="mb-8 mt-1.5 text-[14px] text-fg-3">Two minutes from now you&apos;ll see who you share ground with.</p>
      <AuthForm mode="signup" />
    </>
  );
}
