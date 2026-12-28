import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/rbac";
import { shipmentStatusSchema } from "@/lib/validators";
import { cacheDelPattern } from "@/lib/redis";
import { createNotification, logActivity, notifyStaff } from "@/lib/activity";
import { emitShipmentUpdate, emitSocketEvent } from "@/lib/socket";
import { SHIPMENT_STATUS_LABELS } from "@/lib/constants";
import { sanitizeString } from "@/lib/utils";
import {
  buildTrackingNotes,
  recordTrackingEvent,
  validateStatusTransition,
} from "@/lib/tracking";

export async function POST(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const auth = await requireAuth(["SUPER_ADMIN", "ADMIN", "FLEET_MANAGER", "DRIVER"]);
  if (auth.error) return auth.error;

  try {
    const body = await req.json();
    const parsed = shipmentStatusSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid status update" },
        { status: 400 }
      );
    }

    const shipment = await prisma.shipment.findUnique({
      where: { id: params.id },
      include: {
        driver: {
          select: {
            id: true,
            user: { select: { id: true, name: true, isActive: true, role: true } },
          },
        },
        vehicle: { select: { id: true, registrationNumber: true } },
        delivery: true,
      },
    });
    if (!shipment) {
      return NextResponse.json({ error: "Shipment not found" }, { status: 404 });
    }

    // Drivers can only update shipments assigned to them
    if (auth.session.role === "DRIVER") {
      if (!shipment.driver || shipment.driver.user.id !== auth.session.userId) {
        return NextResponse.json(
          { error: "Forbidden: you can only update your assigned deliveries." },
          { status: 403 }
        );
      }
    }

    // Strictly validate status workflow transition
    const check = validateStatusTransition({
      from: shipment.status,
      to: parsed.data.status,
      role: auth.session.role,
      hasDriver: Boolean(shipment.driverId),
    });
    if (!check.ok) {
      return NextResponse.json({ error: check.error }, { status: 400 });
    }

    const { status, locationName, latitude, longitude, notes, recipientName, proofNotes } = parsed.data;
    const now = new Date();
    const lat =
      latitude ??
      (status === "DELIVERED"
        ? shipment.deliveryLat
        : status === "PICKED_UP"
          ? shipment.pickupLat
          : (shipment.pickupLat + shipment.deliveryLat) / 2);
    const lng =
      longitude ??
      (status === "DELIVERED"
        ? shipment.deliveryLng
        : status === "PICKED_UP"
          ? shipment.pickupLng
          : (shipment.pickupLng + shipment.deliveryLng) / 2);

    const resolvedLocation = locationName
      ? sanitizeString(locationName)
      : status === "DELIVERED"
        ? shipment.deliveryCity
        : status === "PICKED_UP"
          ? shipment.pickupCity
          : status === "OUT_FOR_DELIVERY"
            ? `${shipment.deliveryCity} (Local Delivery)`
            : `${shipment.pickupCity} → ${shipment.deliveryCity}`;

    const resolvedNotes = buildTrackingNotes([
      status === "DELIVERED" && !notes && !proofNotes ? "Delivery completed" : null,
      notes ? sanitizeString(notes) : null,
      status === "DELIVERED" && recipientName
        ? `Received by: ${sanitizeString(recipientName)}`
        : null,
      proofNotes ? `POD: ${sanitizeString(proofNotes)}` : null,
      `Updated by ${auth.session.name}`,
    ]);

    const updated = await prisma.$transaction(async (tx) => {
      const sh = await tx.shipment.update({
        where: { id: shipment.id },
        data: {
          status,
          ...(status === "DELIVERED" && !shipment.actualDelivery ? { actualDelivery: now } : {}),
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

      const event = await recordTrackingEvent(tx, {
        shipmentId: shipment.id,
        status,
        latitude: lat,
        longitude: lng,
        locationName: resolvedLocation,
        notes: resolvedNotes,
        isSimulated: false,
        recordedAt: now,
      });

      if (shipment.driverId) {
        if (status === "PICKED_UP") {
          await tx.delivery.upsert({
            where: { shipmentId: shipment.id },
            update: { pickedUpAt: now },
            create: {
              shipmentId: shipment.id,
              driverId: shipment.driverId,
              vehicleId: shipment.vehicleId,
              assignedAt: shipment.createdAt,
              pickedUpAt: now,
            },
          });
        }

        if (status === "DELIVERED") {
          const isOnTime = now <= shipment.estimatedDelivery;
          const alreadyDelivered = Boolean(shipment.delivery?.deliveredAt);

          await tx.delivery.upsert({
            where: { shipmentId: shipment.id },
            update: {
              deliveredAt: now,
              recipientName: recipientName ? sanitizeString(recipientName) : shipment.delivery?.recipientName ?? null,
              proofNotes: proofNotes
                ? sanitizeString(proofNotes)
                : notes
                  ? sanitizeString(notes)
                  : shipment.delivery?.proofNotes ?? null,
              isOnTime,
            },
            create: {
              shipmentId: shipment.id,
              driverId: shipment.driverId,
              vehicleId: shipment.vehicleId,
              deliveredAt: now,
              recipientName: recipientName ? sanitizeString(recipientName) : null,
              proofNotes: proofNotes ? sanitizeString(proofNotes) : notes ? sanitizeString(notes) : null,
              isOnTime,
            },
          });

          // Guard against double-counting driver totals
          if (!alreadyDelivered) {
            await tx.driver.update({
              where: { id: shipment.driverId },
              data: {
                totalDeliveries: { increment: 1 },
                ...(isOnTime ? { onTimeDeliveries: { increment: 1 } } : {}),
              },
            });
          }
        }

        // Release driver & vehicle when terminal state reached and no other active shipments remain
        if (status === "DELIVERED" || status === "CANCELLED") {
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
          if (shipment.vehicleId) {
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
        }
      }

      return { sh, event };
    });

    await cacheDelPattern("dashboard:");
    await cacheDelPattern("analytics:");

    await createNotification({
      userId: shipment.customerId,
      title: `Shipment ${SHIPMENT_STATUS_LABELS[status]}`,
      message: `Shipment ${shipment.trackingCode} is now ${SHIPMENT_STATUS_LABELS[status]}.`,
      type: status === "DELIVERED" ? "SUCCESS" : status === "CANCELLED" ? "ALERT" : "INFO",
      link: `/shipments/${shipment.id}`,
    });

    if (auth.session.role === "DRIVER") {
      await notifyStaff({
        title: `Delivery ${SHIPMENT_STATUS_LABELS[status]}`,
        message: `${auth.session.name} updated ${shipment.trackingCode} to ${SHIPMENT_STATUS_LABELS[status]}.`,
        type: status === "DELIVERED" ? "SUCCESS" : "INFO",
        link: `/shipments/${shipment.id}`,
      });
    } else if (shipment.driver?.user?.id) {
      await createNotification({
        userId: shipment.driver.user.id,
        title: `Shipment status updated`,
        message: `${shipment.trackingCode} was marked ${SHIPMENT_STATUS_LABELS[status]} by ${auth.session.name}.`,
        type: status === "CANCELLED" ? "ALERT" : "INFO",
        link: "/driver-portal",
      });
    }

    await logActivity({
      userId: auth.session.userId,
      action: "UPDATE_SHIPMENT_STATUS",
      entity: "Shipment",
      entityId: shipment.id,
      details: {
        trackingCode: shipment.trackingCode,
        from: shipment.status,
        to: status,
        locationName: resolvedLocation,
      },
    });

    emitShipmentUpdate(shipment.id, {
      shipmentId: shipment.id,
      trackingCode: shipment.trackingCode,
      status,
      driverId: shipment.driverId,
      driverName: shipment.driver?.user.name || null,
      customerId: shipment.customerId,
      latitude: lat,
      longitude: lng,
      locationName: resolvedLocation,
      isSimulated: false,
      recordedAt: now.toISOString(),
      trackingEvent: {
        ...updated.event,
        recordedAt: updated.event.recordedAt.toISOString(),
      },
    });
    if (status === "DELIVERED" || status === "CANCELLED") {
      emitSocketEvent("driver:availability", { driverId: shipment.driverId });
    }

    return NextResponse.json({ shipment: updated.sh, event: updated.event });
  } catch (err) {
    console.error("[Status Update]", err);
    return NextResponse.json({ error: "Failed to update shipment status" }, { status: 500 });
  }
}
