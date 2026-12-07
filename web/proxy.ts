import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { SESSION_COOKIE, verifySession } from "@/lib/session";

/**
 * Optimistic route protection: a quick JWT check before rendering. Pages and Server Actions still verify the
 * user themselves (requireUser), so this is a convenience, not the security boundary.
 */
const APP_PATHS = ["/dashboard", "/background", "/people", "/messages", "/pipeline", "/database"];
const AUTH_PATHS = ["/login", "/signup"];

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const session = await verifySession(request.cookies.get(SESSION_COOKIE)?.value);
  const inApp = APP_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));

  if (inApp && !session) {
    const url = new URL("/login", request.url);
    url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }
  if (AUTH_PATHS.includes(pathname) && session) {
    return NextResponse.redirect(new URL("/dashboard", request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/dashboard/:path*", "/background/:path*", "/people/:path*", "/messages/:path*", "/pipeline/:path*",
    "/database/:path*", "/login", "/signup"],
};
