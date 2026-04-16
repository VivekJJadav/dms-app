import { NextRequest, NextResponse } from "next/server";
import { jwtVerify } from "jose";
import { createClient as createSupabaseClient } from "@/utils/supabase/middleware";

// ─── Configuration ────────────────────────────────────────────────────────────

const JWT_SECRET = new TextEncoder().encode(
  process.env.JWT_SECRET || "CHANGE-ME-IN-PRODUCTION"
);

// Routes that don't require authentication
const PUBLIC_ROUTES = [
  "/api/auth/register",
  "/api/auth/login",
  "/api/auth/refresh",
  "/api/auth/logout",
  "/api/auth/oauth",
  "/api/health",
];

// Rate limiting — in-memory sliding window (swap to Redis in production)
const rateLimitMap = new Map<string, { count: number; windowStart: number }>();
const RATE_LIMIT_WINDOW_MS = 60_000; // 1 minute
const RATE_LIMIT_MAX_REQUESTS = 100; // per window

// CSRF — Double Submit Cookie pattern
const CSRF_COOKIE_NAME = "csrf-token";
const CSRF_HEADER_NAME = "x-csrf-token";
const MUTATING_METHODS = ["POST", "PUT", "PATCH", "DELETE"];

// ─── Middleware ────────────────────────────────────────────────────────────────

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // Set up Supabase response for session refreshing
  let response = await createSupabaseClient(req);

  // Only apply existing API logic (Auth/Rate Limiting/CSRF) to API routes
  if (!pathname.startsWith("/api")) {
    return response;
  }

  // ─── Rate Limiting ──────────────────────────────────────────
  const clientIP =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip") ||
    "unknown";

  const now = Date.now();
  const rateEntry = rateLimitMap.get(clientIP);

  if (rateEntry) {
    if (now - rateEntry.windowStart > RATE_LIMIT_WINDOW_MS) {
      // Window expired, reset
      rateLimitMap.set(clientIP, { count: 1, windowStart: now });
    } else {
      rateEntry.count++;
      if (rateEntry.count > RATE_LIMIT_MAX_REQUESTS) {
        return NextResponse.json(
          { success: false, error: "Rate limit exceeded. Try again later." },
          { status: 429 }
        );
      }
    }
  } else {
    rateLimitMap.set(clientIP, { count: 1, windowStart: now });
  }

  // Periodically clean up old entries to prevent memory leak
  if (rateLimitMap.size > 10000) {
    for (const [key, entry] of rateLimitMap) {
      if (now - entry.windowStart > RATE_LIMIT_WINDOW_MS) {
        rateLimitMap.delete(key);
      }
    }
  }

  // ─── CSRF Protection ───────────────────────────────────────
  if (MUTATING_METHODS.includes(req.method)) {
    const isPublicAuth = PUBLIC_ROUTES.some((route) =>
      pathname.startsWith(route)
    );

    // Skip CSRF for auth routes (they don't have a session yet)
    if (!isPublicAuth) {
      const csrfCookie = req.cookies.get(CSRF_COOKIE_NAME)?.value;
      const csrfHeader = req.headers.get(CSRF_HEADER_NAME);

      if (!csrfCookie || !csrfHeader || csrfCookie !== csrfHeader) {
        return NextResponse.json(
          { success: false, error: "CSRF validation failed" },
          { status: 403 }
        );
      }
    }
  }

  // ─── JWT Gate ───────────────────────────────────────────────
  const isPublic = PUBLIC_ROUTES.some((route) => pathname.startsWith(route));

  if (!isPublic) {
    const accessToken = req.cookies.get("accessToken")?.value;

    if (!accessToken) {
      return NextResponse.json(
        { success: false, error: "Authentication required" },
        { status: 401 }
      );
    }

    try {
      const { payload } = await jwtVerify(accessToken, JWT_SECRET);
      if (payload.type !== "access") {
        return NextResponse.json(
          { success: false, error: "Invalid token type" },
          { status: 401 }
        );
      }
    } catch {
      return NextResponse.json(
        { success: false, error: "Invalid or expired token" },
        { status: 401 }
      );
    }
  }

  // ─── Set CSRF cookie if not present ─────────────────────────
  if (!req.cookies.has(CSRF_COOKIE_NAME)) {
    const csrfToken = crypto.randomUUID();
    response.cookies.set(CSRF_COOKIE_NAME, csrfToken, {
      httpOnly: false, // Must be readable by JS for Double Submit
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
      path: "/",
    });
  }

  return response;
}

// ─── Matcher ──────────────────────────────────────────────────────────────────

export const config = {
  matcher: ["/api/:path*"],
};
