import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/rbac";
import { updateVehicleSchema } from "@/lib/validators";
import { cacheDelPattern } from "@/lib/redis";
import { logActivity } from "@/lib/activity";

export async function GET(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  const auth = await requireAuth(["SUPER_ADMIN", "ADMIN", "FLEET_MANAGER"]);
  if (auth.error) return auth.error;

  const vehicle = await prisma.vehicle.findUnique({
    where: { id: params.id },
    include: {
      driver: { include: { user: { select: { name: true, email: true, phone: true } } } },
      maintenanceRecords: { orderBy: { scheduledDate: "desc" } },
      shipments: { orderBy: { createdAt: "desc" }, take: 15 },
    },
  });

  if (!vehicle) {
    return NextResponse.json({ error: "Vehicle not found" }, { status: 404 });
  }
  return NextResponse.json({ vehicle });
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const auth = await requireAuth(["SUPER_ADMIN", "ADMIN", "FLEET_MANAGER"]);
  if (auth.error) return auth.error;

  try {
    const body = await req.json();
    const parsed = updateVehicleSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid vehicle update" },
        { status: 400 }
      );
    }

    const v = parsed.data;
    const updated = await prisma.vehicle.update({
      where: { id: params.id },
      data: {
        ...v,
        ...(v.lastServiceDate !== undefined
          ? { lastServiceDate: v.lastServiceDate ? new Date(v.lastServiceDate) : null }
          : {}),
        ...(v.nextServiceDate !== undefined
          ? { nextServiceDate: v.nextServiceDate ? new Date(v.nextServiceDate) : null }
          : {}),
      },
    });

    await cacheDelPattern("dashboard:");
    await cacheDelPattern("analytics:");

    await logActivity({
      userId: auth.session.userId,
      action: "UPDATE_VEHICLE",
      entity: "Vehicle",
      entityId: updated.id,
      details: { registrationNumber: updated.registrationNumber, status: updated.status },
    });

    return NextResponse.json({ vehicle: updated });
  } catch (err) {
    console.error("[Update Vehicle]", err);
    return NextResponse.json({ error: "Failed to update vehicle" }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  const auth = await requireAuth(["SUPER_ADMIN", "ADMIN", "FLEET_MANAGER"]);
  if (auth.error) return auth.error;

  await prisma.vehicle.delete({ where: { id: params.id } });
  await cacheDelPattern("dashboard:");
  await cacheDelPattern("analytics:");

  await logActivity({
    userId: auth.session.userId,
    action: "DELETE_VEHICLE",
    entity: "Vehicle",
    entityId: params.id,
  });

  return NextResponse.json({ message: "Vehicle removed" });
}
