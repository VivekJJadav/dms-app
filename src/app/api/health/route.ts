import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET() {
  try {
    // Verify DB connectivity
    await prisma.$queryRaw`SELECT 1`;

    return NextResponse.json(
      {
        success: true,
        data: {
          status: "ok",
          timestamp: new Date().toISOString(),
          uptime: process.uptime(),
        },
      },
      { status: 200 }
    );
  } catch {
    return NextResponse.json(
      {
        success: false,
        error: "Database connection failed",
        data: {
          status: "unhealthy",
          timestamp: new Date().toISOString(),
        },
      },
      { status: 503 }
    );
  }
}
