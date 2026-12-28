import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/rbac";
import { createMaintenanceSchema } from "@/lib/validators";
import { logActivity } from "@/lib/activity";
import { cacheDelPattern } from "@/lib/redis";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const auth = await requireAuth(["SUPER_ADMIN", "ADMIN", "FLEET_MANAGER"]);
  if (auth.error) return auth.error;

  const { searchParams } = new URL(req.url);
  const vehicleId = searchParams.get("vehicleId");

  const records = await prisma.maintenance.findMany({
    where: vehicleId ? { vehicleId } : undefined,
    include: {
      vehicle: {
        select: { id: true, registrationNumber: true, make: true, model: true, status: true },
      },
    },
    orderBy: { scheduledDate: "desc" },
  });

  return NextResponse.json({ records });
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth(["SUPER_ADMIN", "ADMIN", "FLEET_MANAGER"]);
  if (auth.error) return auth.error;

  try {
    const body = await req.json();
    const parsed = createMaintenanceSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid maintenance record" },
        { status: 400 }
      );
    }

    const m = parsed.data;
    const record = await prisma.$transaction(async (tx) => {
      const created = await tx.maintenance.create({
        data: {
          vehicleId: m.vehicleId,
          type: m.type,
          description: m.description,
          costUsd: m.costUsd,
          serviceProvider: m.serviceProvider || null,
          status: m.status,
          scheduledDate: new Date(m.scheduledDate),
          completedDate: m.completedDate ? new Date(m.completedDate) : null,
          odometerKm: m.odometerKm ?? null,
        },
        include: {
          vehicle: { select: { id: true, registrationNumber: true, make: true, model: true } },
        },
      });

      if (m.status === "IN_PROGRESS") {
        await tx.vehicle.update({
          where: { id: m.vehicleId },
          data: { status: "MAINTENANCE" },
        });
      }
      if (m.status === "COMPLETED") {
        await tx.vehicle.update({
          where: { id: m.vehicleId },
          data: {
            lastServiceDate: m.completedDate ? new Date(m.completedDate) : new Date(),
            status: "AVAILABLE",
          },
        });
      }

      return created;
    });

    await cacheDelPattern("dashboard:");
    await logActivity({
      userId: auth.session.userId,
      action: "CREATE_MAINTENANCE",
      entity: "Maintenance",
      entityId: record.id,
      details: { vehicle: record.vehicle.registrationNumber, type: record.type },
    });

    return NextResponse.json({ record }, { status: 201 });
  } catch (err) {
    console.error("[Create Maintenance]", err);
    return NextResponse.json({ error: "Failed to log maintenance" }, { status: 500 });
  }
}
