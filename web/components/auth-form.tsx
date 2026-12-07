"use client";

import Link from "next/link";
import { useActionState } from "react";
import { login, signup, type AuthState } from "@/app/actions/auth";
import { Button } from "./ui";

export function AuthForm({ mode, next }: { mode: "login" | "signup"; next?: string }) {
  const [state, action, pending] = useActionState<AuthState, FormData>(mode === "login" ? login : signup, undefined);
  const isSignup = mode === "signup";

  return (
    <form action={action} className="space-y-4" noValidate>
      {next && <input type="hidden" name="next" value={next} />}
      {isSignup && (
        <div>
          <label htmlFor="fullName" className="label">Full name</label>
          <input id="fullName" name="fullName" className="field" autoComplete="name" placeholder="Priya Sharma"
            defaultValue={state?.fields?.fullName} required minLength={2} />
        </div>
      )}
      <div>
        <label htmlFor="email" className="label">Email</label>
        <input id="email" name="email" type="email" className="field" autoComplete="email" placeholder="you@college.edu"
          defaultValue={state?.fields?.email} required />
      </div>
      <div>
        <div className="flex items-center justify-between">
          <label htmlFor="password" className="label">Password</label>
          {isSignup && <span className="mb-1.5 text-[12px] text-fg-4">8 characters or more</span>}
        </div>
        <input id="password" name="password" type="password" className="field"
          autoComplete={isSignup ? "new-password" : "current-password"} placeholder="••••••••" required minLength={8} />
      </div>

      {state?.error && (
        <p role="alert" className="rounded-lg border border-bad/25 bg-bad/10 px-3 py-2 text-[13px] text-bad">{state.error}</p>
      )}

      <Button type="submit" variant="primary" size="lg" className="w-full" disabled={pending}>
        {pending ? (isSignup ? "Creating your account" : "Logging in") : isSignup ? "Create account" : "Log in"}
      </Button>

      <p className="pt-1 text-center text-[13px] text-fg-3">
        {isSignup ? "Already have an account? " : "New to synQ? "}
        <Link href={isSignup ? "/login" : "/signup"} className="font-medium text-fg underline-offset-4 hover:underline">
          {isSignup ? "Log in" : "Create an account"}
        </Link>
      </p>
    </form>
  );
}
