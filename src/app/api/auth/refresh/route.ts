import { NextResponse } from "next/server";
import { getTokenFromCookies, setAuthCookies } from "@/lib/auth";
import { refreshSession, AuthError } from "@/services/auth.service";

export async function POST() {
  try {
    const refreshTokenValue = await getTokenFromCookies("refreshToken");

    if (!refreshTokenValue) {
      return NextResponse.json(
        { success: false, error: "Refresh token not found" },
        { status: 401 }
      );
    }

    // refreshSession now handles JWT verification, DB lookup,
    // reuse detection, and token rotation internally
    const tokens = await refreshSession(refreshTokenValue);

    // Set new cookies
    await setAuthCookies(tokens.accessToken, tokens.refreshToken);

    return NextResponse.json(
      {
        success: true,
        data: { message: "Token refreshed successfully" },
      },
      { status: 200 }
    );
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json(
        { success: false, error: error.message },
        { status: error.statusCode }
      );
    }

    console.error("Refresh error:", error);
    return NextResponse.json(
      { success: false, error: "Internal server error" },
      { status: 500 }
    );
  }
}
