import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { registerSchema } from "@/lib/validation";
import { registerUser, AuthError } from "@/services/auth.service";
import { setAuthCookies } from "@/lib/auth";
import { listRoles } from "@/services/workflow.service";

export async function GET() {
  try {
    const roles = await listRoles();
    return NextResponse.json({ success: true, data: roles });
  } catch (error) {
    console.error("Register roles error:", error);
    return NextResponse.json(
      { success: false, error: "Internal server error" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();

    // Validate input
    const result = registerSchema.safeParse(body);
    if (!result.success) {
      return NextResponse.json(
        {
          success: false,
          error: "Validation failed",
          errors: result.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const { email, password, roleId } = result.data;

    // Register user
    const tokens = await registerUser(email, password, roleId);

    // Set HTTP-only cookies
    await setAuthCookies(tokens.accessToken, tokens.refreshToken);

    return NextResponse.json(
      {
        success: true,
        data: { message: "Registration successful" },
      },
      { status: 201 }
    );
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json(
        { success: false, error: error.message },
        { status: error.statusCode }
      );
    }

    if (error instanceof Prisma.PrismaClientInitializationError) {
      return NextResponse.json(
        {
          success: false,
          error: "Database unavailable. Start PostgreSQL and try again.",
        },
        { status: 503 }
      );
    }

    console.error("Registration error:", error);
    return NextResponse.json(
      { success: false, error: "Internal server error" },
      { status: 500 }
    );
  }
}
