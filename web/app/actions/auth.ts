"use server";

import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { query } from "@/lib/db";
import { SESSION_COOKIE, sessionCookieOptions, signSession } from "@/lib/session";

export type AuthState = { error?: string; fields?: { fullName?: string; email?: string } } | undefined;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

async function startSession(user: { id: string; email: string; full_name: string }) {
  const token = await signSession({ sub: user.id, email: user.email, name: user.full_name });
  (await cookies()).set(SESSION_COOKIE, token, sessionCookieOptions);
}

export async function signup(_: AuthState, formData: FormData): Promise<AuthState> {
  const fullName = String(formData.get("fullName") ?? "").trim().replace(/\s+/g, " ");
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const fields = { fullName, email };
  if (fullName.length < 2) return { error: "Please enter your full name.", fields };
  if (!EMAIL_RE.test(email)) return { error: "That email doesn't look right.", fields };
  if (password.length < 8) return { error: "Use at least 8 characters for your password.", fields };

  const existing = await query("select 1 from users where email = $1", [email]);
  if (existing.length) return { error: "An account with this email already exists. Try logging in.", fields };

  const hash = await bcrypt.hash(password, 10);
  const [user] = await query<{ id: string; email: string; full_name: string }>(
    "insert into users (email, password_hash, full_name) values ($1, $2, $3) returning id, email, full_name",
    [email, hash, fullName],
  );
  await startSession(user);
  redirect("/background");
}

export async function login(_: AuthState, formData: FormData): Promise<AuthState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const fields = { email };
  if (!EMAIL_RE.test(email) || !password) return { error: "Enter your email and password.", fields };

  const [user] = await query<{ id: string; email: string; full_name: string; password_hash: string }>(
    "select id, email, full_name, password_hash from users where email = $1",
    [email],
  );
  // Same message for unknown email and wrong password, so accounts can't be discovered.
  if (!user || !(await bcrypt.compare(password, user.password_hash))) {
    return { error: "Wrong email or password.", fields };
  }
  await startSession(user);
  const profile = await query("select 1 from profiles where user_id = $1 and profile is not null", [user.id]);
  if (!profile.length) redirect("/background");
  const next = String(formData.get("next") ?? "");
  // only same-site paths, never "//evil.com"
  redirect(/^\/(?!\/)[\w\-/?=&%.]*$/.test(next) ? next : "/dashboard");
}

export async function logout() {
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/");
}
