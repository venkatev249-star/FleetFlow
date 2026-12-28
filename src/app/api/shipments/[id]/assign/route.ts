import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/rbac";
import { assignShipmentSchema } from "@/lib/validators";
import { cacheDelPattern } from "@/lib/redis";
import { createNotification, logActivity } from "@/lib/activity";
import { emitShipmentUpdate, emitSocketEvent } from "@/lib/socket";
import { buildTrackingNotes, recordTrackingEvent } from "@/lib/tracking";

export async function POST(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const auth = await requireAuth(["SUPER_ADMIN", "ADMIN", "FLEET_MANAGER"]);
  if (auth.error) return auth.error;

  try {
    const body = await req.json();
    const parsed = assignShipmentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid assignment" },
        { status: 400 }
      );
    }

    const shipment = await prisma.shipment.findUnique({
      where: { id: params.id },
      include: {
        driver: {
          select: {
            id: true,
            user: { select: { id: true, name: true } },
          },
        },
        vehicle: {
          select: { id: true, registrationNumber: true },
        },
      },
    });
    if (!shipment) {
      return NextResponse.json({ error: "Shipment not found" }, { status: 404 });
    }

    if (shipment.status === "DELIVERED" || shipment.status === "CANCELLED") {
      return NextResponse.json(
        { error: `Cannot assign a driver to a ${shipment.status.toLowerCase()} shipment.` },
        { status: 400 }
      );
    }

    const driver = await prisma.driver.findUnique({
      where: { id: parsed.data.driverId },
      include: {
        user: { select: { id: true, name: true, email: true, role: true, isActive: true } },
      },
    });
    if (!driver) {
      return NextResponse.json(
        { error: "Selected driver was not found. Refresh the Drivers list and try again." },
        { status: 404 }
      );
    }
    if (!driver.user.isActive || driver.user.role !== "DRIVER") {
      return NextResponse.json(
        { error: "Only active Driver accounts can be assigned to a shipment." },
        { status: 400 }
      );
    }
    if (driver.availability === "ON_LEAVE") {
      return NextResponse.json(
        { error: `${driver.user.name} is currently on leave and cannot be assigned.` },
        { status: 400 }
      );
    }

    const vehicleId = parsed.data.vehicleId || driver.assignedVehicleId || null;
    if (vehicleId) {
      const vehicle = await prisma.vehicle.findUnique({
        where: { id: vehicleId },
        select: { id: true, status: true, registrationNumber: true },
      });
      if (!vehicle) {
        return NextResponse.json({ error: "Selected vehicle not found." }, { status: 404 });
      }
      if (vehicle.status === "MAINTENANCE" || vehicle.status === "RETIRED") {
        return NextResponse.json(
          { error: `Vehicle ${vehicle.registrationNumber} is currently ${vehicle.status.toLowerCase()} and cannot be assigned.` },
          { status: 400 }
        );
      }
    }

    const isSameDriver = shipment.driverId === driver.id;
    const isSameVehicle = (shipment.vehicleId || null) === vehicleId;
    if (isSameDriver && isSameVehicle && shipment.status !== "PENDING") {
      return NextResponse.json({
        shipment,
        message: "Driver and vehicle are already assigned to this shipment.",
      });
    }

    const isReassign = Boolean(shipment.driverId && shipment.driverId !== driver.id);
    const isVehicleOnlyUpdate = isSameDriver && !isSameVehicle;
    const nextStatus = shipment.status === "PENDING" ? "ASSIGNED" : shipment.status;
    const now = new Date();

    const updated = await prisma.$transaction(async (tx) => {
      const sh = await tx.shipment.update({
        where: { id: shipment.id },
        data: {
          driverId: driver.id,
          vehicleId,
          routeId: parsed.data.routeId ?? shipment.routeId,
          status: nextStatus,
        },
        include: {
          driver: {
            select: {
              id: true,
              licenseNumber: true,
              availability: true,
              user: { select: { id: true, name: true, email: true, role: true, isActive: true } },
            },
          },
          vehicle: { select: { id: true, registrationNumber: true } },
        },
      });

      await tx.delivery.upsert({
        where: { shipmentId: shipment.id },
        update: { driverId: driver.id, vehicleId, assignedAt: now },
        create: { shipmentId: shipment.id, driverId: driver.id, vehicleId, assignedAt: now },
      });

      await tx.driver.update({
        where: { id: driver.id },
        data: { availability: "ON_DUTY" },
      });

      if (vehicleId) {
        await tx.vehicle.update({
          where: { id: vehicleId },
          data: { status: "IN_USE" },
        });
      }

      // Release previous driver if reassigned and they have no other active shipments
      if (isReassign && shipment.driverId) {
        const otherActive = await tx.shipment.count({
          where: {
            driverId: shipment.driverId,
            id: { not: shipment.id },
            status: { in: ["ASSIGNED", "PICKED_UP", "IN_TRANSIT", "OUT_FOR_DELIVERY"] },
          },
        });
        if (otherActive === 0) {
          await tx.driver.update({
            where: { id: shipment.driverId },
            data: { availability: "AVAILABLE" },
          });
        }
      }

      // Release previous vehicle if changed and it has no other active shipments
      if (shipment.vehicleId && shipment.vehicleId !== vehicleId) {
        const otherVehicleActive = await tx.shipment.count({
          where: {
            vehicleId: shipment.vehicleId,
            id: { not: shipment.id },
            status: { in: ["ASSIGNED", "PICKED_UP", "IN_TRANSIT", "OUT_FOR_DELIVERY"] },
          },
        });
        if (otherVehicleActive === 0) {
          await tx.vehicle.update({
            where: { id: shipment.vehicleId },
            data: { status: "AVAILABLE" },
          });
        }
      }

      const event = await recordTrackingEvent(tx, {
        shipmentId: shipment.id,
        status: nextStatus,
        latitude: shipment.pickupLat,
        longitude: shipment.pickupLng,
        locationName: shipment.pickupCity,
        notes: buildTrackingNotes([
          isVehicleOnlyUpdate
            ? `Vehicle updated for driver ${driver.user.name}`
            : isReassign
              ? `Reassigned to driver ${driver.user.name} (was ${shipment.driver?.user.name || "previous driver"})`
              : `Assigned to driver ${driver.user.name}`,
          sh.vehicle ? `Vehicle: ${sh.vehicle.registrationNumber}` : "No vehicle assigned",
          `By: ${auth.session.name}`,
        ]),
        isSimulated: false,
        recordedAt: now,
      });

      return { sh, event };
    });

    await cacheDelPattern("dashboard:");
    await cacheDelPattern("analytics:");

    await createNotification({
      userId: driver.user.id,
      title: isReassign ? "Shipment reassigned to you" : "New shipment assigned",
      message: `You have been assigned shipment ${updated.sh.trackingCode} (${shipment.pickupCity} → ${shipment.deliveryCity}).`,
      type: "INFO",
      link: "/driver-portal",
    });

    if (isReassign && shipment.driver?.user?.id) {
      await createNotification({
        userId: shipment.driver.user.id,
        title: "Shipment reassigned",
        message: `Shipment ${updated.sh.trackingCode} has been reassigned to another driver.`,
        type: "INFO",
        link: "/driver-portal",
      });
    }

    await createNotification({
      userId: shipment.customerId,
      title: isReassign ? "Driver updated for your shipment" : "Driver assigned to your shipment",
      message: `${driver.user.name} has been assigned to shipment ${updated.sh.trackingCode}.`,
      type: "INFO",
      link: `/shipments/${shipment.id}`,
    });

    await logActivity({
      userId: auth.session.userId,
      action: isReassign ? "REASSIGN_SHIPMENT" : "ASSIGN_SHIPMENT",
      entity: "Shipment",
      entityId: shipment.id,
      details: {
        driverId: driver.id,
        driverName: driver.user.name,
        vehicleId,
        trackingCode: updated.sh.trackingCode,
      },
    });

    emitShipmentUpdate(updated.sh.id, {
      shipmentId: updated.sh.id,
      trackingCode: updated.sh.trackingCode,
      status: updated.sh.status,
      driverId: driver.id,
      driverName: driver.user.name,
      customerId: shipment.customerId,
      trackingEvent: {
        ...updated.event,
        recordedAt: updated.event.recordedAt.toISOString(),
      },
    });
    emitSocketEvent("driver:availability", { driverId: driver.id, availability: "ON_DUTY" });
    if (isReassign && shipment.driverId) {
      emitSocketEvent("driver:availability", { driverId: shipment.driverId });
    }

    return NextResponse.json({ shipment: updated.sh, event: updated.event });
  } catch (err) {
    console.error("[Assign Shipment]", err);
    return NextResponse.json({ error: "Failed to assign shipment" }, { status: 500 });
  }
}
