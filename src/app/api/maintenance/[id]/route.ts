import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/rbac";
import { updateMaintenanceSchema } from "@/lib/validators";
import { cacheDelPattern } from "@/lib/redis";

export async function PATCH(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const auth = await requireAuth(["SUPER_ADMIN", "ADMIN", "FLEET_MANAGER"]);
  if (auth.error) return auth.error;

  const body = await req.json();
  const parsed = updateMaintenanceSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid maintenance update" },
      { status: 400 }
    );
  }

  const m = parsed.data;
  const updated = await prisma.maintenance.update({
    where: { id: params.id },
    data: {
      ...m,
      ...(m.scheduledDate ? { scheduledDate: new Date(m.scheduledDate) } : {}),
      ...(m.completedDate !== undefined
        ? { completedDate: m.completedDate ? new Date(m.completedDate) : null }
        : {}),
    },
  });

  if (m.status === "COMPLETED") {
    await prisma.vehicle.update({
      where: { id: updated.vehicleId },
      data: { status: "AVAILABLE", lastServiceDate: new Date() },
    });
  } else if (m.status === "IN_PROGRESS") {
    await prisma.vehicle.update({
      where: { id: updated.vehicleId },
      data: { status: "MAINTENANCE" },
    });
  }

  await cacheDelPattern("dashboard:");
  return NextResponse.json({ record: updated });
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  const auth = await requireAuth(["SUPER_ADMIN", "ADMIN", "FLEET_MANAGER"]);
  if (auth.error) return auth.error;

  await prisma.maintenance.delete({ where: { id: params.id } });
  return NextResponse.json({ message: "Maintenance record deleted" });
}
