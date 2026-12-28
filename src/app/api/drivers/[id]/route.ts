import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/rbac";
import { updateDriverSchema } from "@/lib/validators";
import { cacheDelPattern } from "@/lib/redis";
import { logActivity } from "@/lib/activity";
import { emitSocketEvent } from "@/lib/socket";

export const dynamic = "force-dynamic";

export async function GET(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  const auth = await requireAuth(["SUPER_ADMIN", "ADMIN", "FLEET_MANAGER", "DRIVER"]);
  if (auth.error) return auth.error;

  const driver = await prisma.driver.findUnique({
    where: { id: params.id },
    include: {
      user: {
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          role: true,
          isActive: true,
          lastLoginAt: true,
          createdAt: true,
        },
      },
      assignedVehicle: true,
      shipments: {
        orderBy: { createdAt: "desc" },
        take: 25,
        include: {
          customer: { select: { name: true, company: true } },
        },
      },
      deliveries: {
        orderBy: { createdAt: "desc" },
        take: 25,
        include: {
          shipment: {
            select: {
              id: true,
              trackingCode: true,
              pickupCity: true,
              deliveryCity: true,
              status: true,
              estimatedDelivery: true,
              actualDelivery: true,
            },
          },
        },
      },
      routes: {
        orderBy: { createdAt: "desc" },
        take: 10,
      },
    },
  });

  if (!driver) {
    return NextResponse.json({ error: "Driver not found" }, { status: 404 });
  }

  if (auth.session.role === "DRIVER" && driver.userId !== auth.session.userId) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  return NextResponse.json({ driver });
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const auth = await requireAuth(["SUPER_ADMIN", "ADMIN", "FLEET_MANAGER"]);
  if (auth.error) return auth.error;

  try {
    const body = await req.json();
    const parsed = updateDriverSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid driver update" },
        { status: 400 }
      );
    }

    const existing = await prisma.driver.findUnique({ where: { id: params.id } });
    if (!existing) {
      return NextResponse.json({ error: "Driver not found" }, { status: 404 });
    }

    const d = parsed.data;

    // Prevent deactivating a driver while they still have active shipments assigned
    if (d.isActive === false) {
      const activeCount = await prisma.shipment.count({
        where: {
          driverId: params.id,
          status: { in: ["PENDING", "ASSIGNED", "PICKED_UP", "IN_TRANSIT", "OUT_FOR_DELIVERY"] },
        },
      });
      if (activeCount > 0) {
        return NextResponse.json(
          {
            error: `Cannot deactivate this driver while ${activeCount} active shipment(s) are assigned. Reassign those shipments first.`,
          },
          { status: 409 }
        );
      }
    }

    if (d.assignedVehicleId) {
      const vehicle = await prisma.vehicle.findUnique({
        where: { id: d.assignedVehicleId },
        select: { id: true },
      });
      if (!vehicle) {
        return NextResponse.json({ error: "Selected vehicle not found" }, { status: 404 });
      }
    }

    if (d.licenseNumber !== undefined) {
      const dup = await prisma.driver.findFirst({
        where: {
          licenseNumber: d.licenseNumber.toUpperCase(),
          id: { not: params.id },
        },
      });
      if (dup) {
        return NextResponse.json(
          { error: "Another driver already uses this license number" },
          { status: 409 }
        );
      }
    }

    const updated = await prisma.$transaction(async (tx) => {
      if (d.name !== undefined || d.phone !== undefined || d.isActive !== undefined) {
        await tx.user.update({
          where: { id: existing.userId },
          data: {
            ...(d.name !== undefined ? { name: d.name } : {}),
            ...(d.phone !== undefined ? { phone: d.phone } : {}),
            ...(d.isActive !== undefined ? { isActive: d.isActive } : {}),
          },
        });
      }

      if (d.assignedVehicleId) {
        await tx.driver.updateMany({
          where: {
            assignedVehicleId: d.assignedVehicleId,
            id: { not: params.id },
          },
          data: { assignedVehicleId: null },
        });
      }

      return tx.driver.update({
        where: { id: params.id },
        data: {
          ...(d.licenseNumber !== undefined ? { licenseNumber: d.licenseNumber.toUpperCase() } : {}),
          ...(d.licenseClass !== undefined ? { licenseClass: d.licenseClass } : {}),
          ...(d.licenseExpiry !== undefined ? { licenseExpiry: new Date(d.licenseExpiry) } : {}),
          ...(d.experienceYears !== undefined ? { experienceYears: d.experienceYears } : {}),
          ...(d.availability !== undefined ? { availability: d.availability } : {}),
          ...(d.address !== undefined ? { address: d.address } : {}),
          ...(d.emergencyContact !== undefined ? { emergencyContact: d.emergencyContact } : {}),
          ...(d.assignedVehicleId !== undefined ? { assignedVehicleId: d.assignedVehicleId || null } : {}),
        },
        include: {
          user: {
            select: { id: true, name: true, email: true, phone: true, role: true, isActive: true },
          },
          assignedVehicle: {
            select: { id: true, registrationNumber: true, make: true, model: true },
          },
        },
      });
    });

    await cacheDelPattern("dashboard:");
    await cacheDelPattern("analytics:");

    await logActivity({
      userId: auth.session.userId,
      action: "UPDATE_DRIVER",
      entity: "Driver",
      entityId: updated.id,
      details: { name: updated.user.name, availability: updated.availability },
    });

    emitSocketEvent("driver:availability", {
      driverId: updated.id,
      availability: updated.availability,
      isActive: updated.user.isActive,
    });

    return NextResponse.json({ driver: updated });
  } catch (err) {
    console.error("[Update Driver]", err);
    return NextResponse.json({ error: "Failed to update driver" }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  const auth = await requireAuth(["SUPER_ADMIN", "ADMIN", "FLEET_MANAGER"]);
  if (auth.error) return auth.error;

  const existing = await prisma.driver.findUnique({
    where: { id: params.id },
    include: { user: { select: { name: true, email: true } } },
  });
  if (!existing) {
    return NextResponse.json({ error: "Driver not found" }, { status: 404 });
  }

  // Protect referential integrity: prevent deleting a driver with active shipments
  const activeCount = await prisma.shipment.count({
    where: {
      driverId: params.id,
      status: { in: ["PENDING", "ASSIGNED", "PICKED_UP", "IN_TRANSIT", "OUT_FOR_DELIVERY"] },
    },
  });
  if (activeCount > 0) {
    return NextResponse.json(
      {
        error: `Cannot delete ${existing.user.name} while they have ${activeCount} active shipment(s). Reassign those shipments first.`,
      },
      { status: 409 }
    );
  }

  await prisma.driver.delete({ where: { id: params.id } });
  await cacheDelPattern("dashboard:");
  await cacheDelPattern("analytics:");

  await logActivity({
    userId: auth.session.userId,
    action: "DELETE_DRIVER",
    entity: "Driver",
    entityId: params.id,
    details: { name: existing.user.name, licenseNumber: existing.licenseNumber },
  });

  emitSocketEvent("driver:availability", { driverId: params.id, deleted: true });

  return NextResponse.json({ message: "Driver profile deleted" });
}
