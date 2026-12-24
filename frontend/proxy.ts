import { type NextRequest, NextResponse } from "next/server";

/**
 * Passes /api on to the backend. The browser talks to one origin only, so the session cookie can stay
 * SameSite=Strict. The address is read at run time: one build works with any backend.
 */
export function proxy(request: NextRequest) {
  const backend = process.env.BACKEND_URL ?? "http://127.0.0.1:8000";
  return NextResponse.rewrite(new URL(request.nextUrl.pathname + request.nextUrl.search, backend));
}

export const config = { matcher: "/api/:path*" };
