import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { SAFE_USER_SELECT } from "@/lib/auth";
import { requireAuth } from "@/lib/rbac";
import { updateUserSchema } from "@/lib/validators";
import { logActivity } from "@/lib/activity";
import { cacheDelPattern } from "@/lib/redis";
import { emitSocketEvent } from "@/lib/socket";

export async function PATCH(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const auth = await requireAuth(["SUPER_ADMIN", "ADMIN"]);
  if (auth.error) return auth.error;

  try {
    const body = await req.json();
    const parsed = updateUserSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid user update" },
        { status: 400 }
      );
    }

    const target = await prisma.user.findUnique({
      where: { id: params.id },
      include: { driverProfile: true },
    });
    if (!target) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    // Only SUPER_ADMIN can edit SUPER_ADMIN or promote to SUPER_ADMIN
    if (
      auth.session.role !== "SUPER_ADMIN" &&
      (target.role === "SUPER_ADMIN" || parsed.data.role === "SUPER_ADMIN")
    ) {
      return NextResponse.json(
        { error: "Only Super Admins can modify Super Admin privileges" },
        { status: 403 }
      );
    }

    // Prevent changing a driver's role away from DRIVER or suspending them while they have active shipments
    if (
      target.driverProfile &&
      ((parsed.data.role && parsed.data.role !== "DRIVER") || parsed.data.isActive === false)
    ) {
      const activeCount = await prisma.shipment.count({
        where: {
          driverId: target.driverProfile.id,
          status: { in: ["PENDING", "ASSIGNED", "PICKED_UP", "IN_TRANSIT", "OUT_FOR_DELIVERY"] },
        },
      });
      if (activeCount > 0) {
        const actionLabel = parsed.data.isActive === false ? "suspend driver" : "change role from Driver";
        return NextResponse.json(
          {
            error: `Cannot ${actionLabel} while ${activeCount} active shipment(s) are assigned. Reassign those shipments first.`,
          },
          { status: 409 }
        );
      }
    }

    const updated = await prisma.$transaction(async (tx) => {
      const user = await tx.user.update({
        where: { id: params.id },
        data: parsed.data,
        select: SAFE_USER_SELECT,
      });

      // Ensure a Driver profile exists whenever a user is promoted to DRIVER
      if (parsed.data.role === "DRIVER" && !target.driverProfile) {
        await tx.driver.create({
          data: {
            userId: user.id,
            licenseNumber: `PENDING-${user.id.slice(-8).toUpperCase()}`,
            licenseClass: "CDL-B",
            licenseExpiry: new Date(Date.now() + 365 * 24 * 3600 * 1000),
            experienceYears: 0,
            availability: "AVAILABLE",
          },
        });
      }

      // If a driver account is suspended, mark them OFFLINE so they aren't picked as available
      if (parsed.data.isActive === false && target.driverProfile) {
        await tx.driver.update({
          where: { id: target.driverProfile.id },
          data: { availability: "OFFLINE" },
        });
      }

      return user;
    });

    await cacheDelPattern("dashboard:");
    await cacheDelPattern("analytics:");

    await logActivity({
      userId: auth.session.userId,
      action: "UPDATE_USER",
      entity: "User",
      entityId: updated.id,
      details: parsed.data as Record<string, unknown>,
    });

    if (target.driverProfile || parsed.data.role === "DRIVER") {
      emitSocketEvent("driver:availability", { userId: updated.id });
    }

    return NextResponse.json({ user: updated });
  } catch (err) {
    console.error("[Update User]", err);
    return NextResponse.json({ error: "Failed to update user" }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  const auth = await requireAuth(["SUPER_ADMIN", "ADMIN"]);
  if (auth.error) return auth.error;

  if (params.id === auth.session.userId) {
    return NextResponse.json({ error: "You cannot delete your own account" }, { status: 400 });
  }

  const target = await prisma.user.findUnique({
    where: { id: params.id },
    include: { driverProfile: true },
  });
  if (!target) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }
  if (target.role === "SUPER_ADMIN" && auth.session.role !== "SUPER_ADMIN") {
    return NextResponse.json({ error: "Only Super Admins can delete Super Admin accounts" }, { status: 403 });
  }

  if (target.driverProfile) {
    const activeCount = await prisma.shipment.count({
      where: {
        driverId: target.driverProfile.id,
        status: { in: ["PENDING", "ASSIGNED", "PICKED_UP", "IN_TRANSIT", "OUT_FOR_DELIVERY"] },
      },
    });
    if (activeCount > 0) {
      return NextResponse.json(
        {
          error: `Cannot delete driver account while ${activeCount} active shipment(s) are assigned. Reassign those shipments first.`,
        },
        { status: 409 }
      );
    }
  }

  await prisma.user.delete({ where: { id: params.id } });
  await cacheDelPattern("dashboard:");
  await cacheDelPattern("analytics:");

  await logActivity({
    userId: auth.session.userId,
    action: "DELETE_USER",
    entity: "User",
    entityId: params.id,
    details: { email: target.email },
  });

  return NextResponse.json({ message: "User deleted" });
}
