import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { query } from "./db";
import { SESSION_COOKIE, verifySession } from "./session";

export type User = { id: string; email: string; fullName: string };

/** The signed-in user, or null. Verifies the JWT and that the account still exists. */
export const getUser = cache(async (): Promise<User | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const session = await verifySession(token);
  if (!session) return null;
  const rows = await query<{ id: string; email: string; full_name: string }>(
    "select id, email, full_name from users where id = $1",
    [session.sub],
  );
  const u = rows[0];
  return u ? { id: u.id, email: u.email, fullName: u.full_name } : null;
});

/** Use in every protected page and Server Action: never trust the client for authorization. */
export async function requireUser(): Promise<User> {
  const user = await getUser();
  if (!user) redirect("/login");
  return user;
}
