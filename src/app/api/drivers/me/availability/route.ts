import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/rbac";
import { cacheDelPattern } from "@/lib/redis";
import { emitSocketEvent } from "@/lib/socket";

const availabilitySchema = z.object({
  availability: z.enum(["AVAILABLE", "ON_DUTY", "ON_LEAVE", "OFFLINE"]),
});

export async function PATCH(req: NextRequest) {
  const auth = await requireAuth(["DRIVER"]);
  if (auth.error) return auth.error;

  const body = await req.json();
  const parsed = availabilitySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid availability status" }, { status: 400 });
  }

  const driver = await prisma.driver.findUnique({ where: { userId: auth.session.userId } });
  if (!driver) {
    return NextResponse.json({ error: "Driver profile not found" }, { status: 404 });
  }

  const updated = await prisma.driver.update({
    where: { id: driver.id },
    data: { availability: parsed.data.availability },
  });

  await cacheDelPattern("dashboard:");
  emitSocketEvent("driver:availability", {
    driverId: updated.id,
    availability: updated.availability,
  });

  return NextResponse.json({ driver: updated });
}
