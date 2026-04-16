import { NextResponse } from "next/server";
import { clearAuthCookies, getTokenFromCookies, verifyToken } from "@/lib/auth";
import { logoutUser } from "@/services/auth.service";

export async function POST() {
  try {
    // Try to identify the user and revoke all their refresh tokens
    const accessToken = await getTokenFromCookies("accessToken");
    if (accessToken) {
      try {
        const payload = await verifyToken(accessToken);
        await logoutUser(payload.userId);
      } catch {
        // Token may be expired — still clear cookies
      }
    }

    await clearAuthCookies();

    return NextResponse.json(
      {
        success: true,
        data: { message: "Logged out successfully" },
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("Logout error:", error);
    return NextResponse.json(
      { success: false, error: "Internal server error" },
      { status: 500 }
    );
  }
}
