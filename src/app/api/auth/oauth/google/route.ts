import { NextRequest, NextResponse } from "next/server";
import { oauthGoogleLogin, AuthError } from "@/services/auth.service";
import { setAuthCookies } from "@/lib/auth";

const GOOGLE_CLIENT_ID = process.env.OAUTH_CLIENT_ID || "";
const GOOGLE_CLIENT_SECRET = process.env.OAUTH_SECRET || "";
const REDIRECT_URI = process.env.OAUTH_REDIRECT_URI || "http://localhost:3000/api/auth/oauth/google";
const OAUTH_STATE_COOKIE = "oauth-google-state";

/**
 * GET /api/auth/oauth/google
 * 
 * Two modes:
 * 1. No `code` param → redirect to Google consent screen
 * 2. With `code` param → handle callback, exchange code for tokens
 */
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const code = searchParams.get("code");
  const state = searchParams.get("state");

  // ─── Redirect to Google ───────────────────────────────────────
  if (!code) {
    if (!GOOGLE_CLIENT_ID) {
      return NextResponse.json(
        { success: false, error: "OAuth not configured" },
        { status: 503 }
      );
    }

    const params = new URLSearchParams({
      client_id: GOOGLE_CLIENT_ID,
      redirect_uri: REDIRECT_URI,
      response_type: "code",
      scope: "openid email profile",
      access_type: "offline",
      prompt: "consent",
      state: crypto.randomUUID(),
    });

    const response = NextResponse.redirect(
      `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`
    );
    response.cookies.set(OAUTH_STATE_COOKIE, params.get("state")!, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/api/auth/oauth/google",
      maxAge: 10 * 60,
    });
    return response;
  }

  // ─── Handle Callback ──────────────────────────────────────────
  try {
    const storedState = req.cookies.get(OAUTH_STATE_COOKIE)?.value;
    if (!state || !storedState || state !== storedState) {
      const response = NextResponse.json(
        { success: false, error: "OAuth state validation failed" },
        { status: 400 }
      );
      response.cookies.delete(OAUTH_STATE_COOKIE);
      return response;
    }

    // Exchange authorization code for tokens
    const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: GOOGLE_CLIENT_ID,
        client_secret: GOOGLE_CLIENT_SECRET,
        redirect_uri: REDIRECT_URI,
        grant_type: "authorization_code",
      }),
    });

    if (!tokenResponse.ok) {
      return NextResponse.json(
        { success: false, error: "Failed to exchange authorization code" },
        { status: 400 }
      );
    }

    const tokenData = await tokenResponse.json();

    // Get user profile from Google
    const profileResponse = await fetch(
      "https://www.googleapis.com/oauth2/v2/userinfo",
      {
        headers: { Authorization: `Bearer ${tokenData.access_token}` },
      }
    );

    if (!profileResponse.ok) {
      return NextResponse.json(
        { success: false, error: "Failed to fetch Google profile" },
        { status: 400 }
      );
    }

    const profile = await profileResponse.json();

    // Login/register via OAuth
    const tokens = await oauthGoogleLogin({
      email: profile.email,
      name: profile.name,
    });

    // Set cookies
    await setAuthCookies(tokens.accessToken, tokens.refreshToken);

    // Redirect to app home
    const response = NextResponse.redirect(new URL("/", req.url));
    response.cookies.delete(OAUTH_STATE_COOKIE);
    return response;
  } catch (error) {
    if (error instanceof AuthError) {
      const response = NextResponse.json(
        { success: false, error: error.message },
        { status: error.statusCode }
      );
      response.cookies.delete(OAUTH_STATE_COOKIE);
      return response;
    }

    console.error("OAuth error:", error);
    const response = NextResponse.json(
      { success: false, error: "OAuth authentication failed" },
      { status: 500 }
    );
    response.cookies.delete(OAUTH_STATE_COOKIE);
    return response;
  }
}
