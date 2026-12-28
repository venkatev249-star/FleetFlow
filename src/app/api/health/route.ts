import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getRedisStatus } from "@/lib/redis";
import { getSocketStatus } from "@/lib/socket";

export const dynamic = "force-dynamic";

export async function GET() {
  let dbHealthy = false;
  let dbError: string | null = null;

  try {
    await prisma.$queryRaw`SELECT 1`;
    dbHealthy = true;
  } catch (err) {
    dbError = err instanceof Error ? err.message : "Database connection failed";
  }

  const redis = getRedisStatus();
  const socket = getSocketStatus();
  const status = dbHealthy ? "ok" : "degraded";

  return NextResponse.json(
    {
      status,
      service: "FleetFlow API",
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.round(process.uptime()),
      checks: {
        database: { healthy: dbHealthy, ...(dbError ? { error: dbError } : {}) },
        cache: redis,
        realtime: socket,
      },
    },
    { status: dbHealthy ? 200 : 503 }
  );
}
