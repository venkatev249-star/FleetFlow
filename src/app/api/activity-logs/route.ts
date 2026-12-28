import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/rbac";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const auth = await requireAuth(["SUPER_ADMIN", "ADMIN"]);
  if (auth.error) return auth.error;

  const { searchParams } = new URL(req.url);
  const limit = Math.min(200, Math.max(10, Number(searchParams.get("limit") || 60)));
  const entity = searchParams.get("entity")?.trim() || "";

  const logs = await prisma.activityLog.findMany({
    where: entity && entity !== "ALL" ? { entity } : undefined,
    include: {
      user: { select: { id: true, name: true, email: true, role: true } },
    },
    orderBy: { createdAt: "desc" },
    take: limit,
  });

  return NextResponse.json({ logs });
}
