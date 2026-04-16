import { NextRequest, NextResponse } from "next/server";
import { verifyToken, getTokenFromCookies, type TokenPayload } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import type { AuthenticatedUser, ApiResponse } from "@/types";

// ─── Types ────────────────────────────────────────────────────────────────────

export type AuthenticatedRequest = NextRequest & {
  user: AuthenticatedUser;
};

type RouteHandler = (
  req: AuthenticatedRequest,
  context: { params: Promise<Record<string, string>> }
) => Promise<NextResponse<ApiResponse>>;

// ─── withAuth ─────────────────────────────────────────────────────────────────

/**
 * Wraps a route handler with JWT authentication.
 * Extracts and verifies the access token from cookies,
 * injects `req.user` with the authenticated user info.
 */
export function withAuth(handler: RouteHandler): (req: NextRequest, context: { params: Promise<Record<string, string>> }) => Promise<NextResponse<ApiResponse>> {
  return async (req: NextRequest, context) => {
    try {
      const token = await getTokenFromCookies("accessToken");

      if (!token) {
        return NextResponse.json(
          { success: false, error: "Authentication required" },
          { status: 401 }
        );
      }

      let payload: TokenPayload;
      try {
        payload = await verifyToken(token);
      } catch {
        return NextResponse.json(
          { success: false, error: "Invalid or expired token" },
          { status: 401 }
        );
      }

      if (payload.type !== "access") {
        return NextResponse.json(
          { success: false, error: "Invalid token type" },
          { status: 401 }
        );
      }

      // Attach user to request
      const authenticatedReq = req as AuthenticatedRequest;
      authenticatedReq.user = {
        userId: payload.userId,
        email: payload.email,
        roleId: payload.roleId,
        roleName: payload.roleName,
      };

      return handler(authenticatedReq, context);
    } catch {
      return NextResponse.json(
        { success: false, error: "Authentication failed" },
        { status: 401 }
      );
    }
  };
}

// ─── withPermission ───────────────────────────────────────────────────────────

/**
 * Wraps a route handler with RBAC permission checking.
 * First authenticates the user (via withAuth), then queries the
 * RolePermission table to verify the user's role has the required permission.
 * 
 * SECURITY INVARIANT: Permission check hits the database every time.
 * No caching of permissions — ensures real-time RBAC enforcement.
 * 
 * Usage:
 *   export const POST = withPermission("document.create", async (req) => { ... });
 */
export function withPermission(permission: string, handler: RouteHandler): (req: NextRequest, context: { params: Promise<Record<string, string>> }) => Promise<NextResponse<ApiResponse>> {
  return withAuth(async (req: AuthenticatedRequest, context) => {
    // Query the RolePermission join table
    const hasPermission = await prisma.rolePermission.findFirst({
      where: {
        roleId: req.user.roleId,
        permission: {
          name: permission,
        },
      },
    });

    if (!hasPermission) {
      return NextResponse.json(
        {
          success: false,
          error: `Forbidden: missing permission '${permission}'`,
        },
        { status: 403 }
      );
    }

    return handler(req, context);
  });
}
