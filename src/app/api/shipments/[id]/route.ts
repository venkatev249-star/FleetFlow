import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth, isStaff } from "@/lib/rbac";
import { updateShipmentSchema } from "@/lib/validators";
import { cacheDelPattern } from "@/lib/redis";
import { createNotification, logActivity } from "@/lib/activity";
import { emitShipmentUpdate, emitSocketEvent } from "@/lib/socket";
import { sanitizeString } from "@/lib/utils";
import { SHIPMENT_STATUS_LABELS } from "@/lib/constants";
import {
  buildTrackingNotes,
  recordTrackingEvent,
  validateStatusTransition,
} from "@/lib/tracking";
import type { ShipmentStatus } from "@prisma/client";

export const dynamic = "force-dynamic";

async function canAccessShipment(session: { userId: string; role: string }, shipmentId: string) {
  const shipment = await prisma.shipment.findUnique({
    where: { id: shipmentId },
    include: {
      customer: { select: { id: true, name: true, email: true, phone: true, company: true } },
      driver: {
        select: {
          id: true,
          userId: true,
          licenseNumber: true,
          licenseClass: true,
          availability: true,
          rating: true,
          user: { select: { id: true, name: true, email: true, phone: true, role: true, isActive: true } },
          assignedVehicle: { select: { id: true, registrationNumber: true, make: true, model: true } },
        },
      },
      vehicle: true,
      route: true,
      originWarehouse: { select: { id: true, code: true, name: true, city: true } },
      destWarehouse: { select: { id: true, code: true, name: true, city: true } },
      delivery: true,
      trackingEvents: {
        orderBy: [{ recordedAt: "desc" }, { createdAt: "desc" }],
        take: 100,
      },
    },
  });

  if (!shipment) return { status: 404 as const, shipment: null };

  if (session.role === "CUSTOMER" && shipment.customerId !== session.userId) {
    return { status: 403 as const, shipment: null };
  }
  if (session.role === "DRIVER" && shipment.driver?.user?.id !== session.userId) {
    return { status: 403 as const, shipment: null };
  }

  return { status: 200 as const, shipment };
}

export async function GET(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const access = await canAccessShipment(auth.session, params.id);
  if (access.status === 404) {
    return NextResponse.json({ error: "Shipment not found" }, { status: 404 });
  }
  if (access.status === 403) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  return NextResponse.json({ shipment: access.shipment });
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const auth = await requireAuth(["SUPER_ADMIN", "ADMIN", "FLEET_MANAGER"]);
  if (auth.error) return auth.error;

  try {
    const body = await req.json();
    const parsed = updateShipmentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid shipment update" },
        { status: 400 }
      );
    }

    const existing = await prisma.shipment.findUnique({
      where: { id: params.id },
      include: {
        driver: { select: { id: true, user: { select: { id: true, name: true } } } },
        vehicle: { select: { id: true, registrationNumber: true } },
        delivery: { select: { id: true, deliveredAt: true, pickedUpAt: true } },
      },
    });
    if (!existing) {
      return NextResponse.json({ error: "Shipment not found" }, { status: 404 });
    }

    const data = parsed.data;
    const isDriverChanging = data.driverId !== undefined && (data.driverId || null) !== existing.driverId;
    const targetDriverId = data.driverId !== undefined ? data.driverId || null : existing.driverId;

    if (data.estimatedDelivery !== undefined) {
      const parsedDate = new Date(data.estimatedDelivery);
      if (Number.isNaN(parsedDate.getTime())) {
        return NextResponse.json(
          { error: "Enter a valid estimated delivery date." },
          { status: 400 }
        );
      }
    }

    if (isDriverChanging) {
      if (existing.status === "DELIVERED" || existing.status === "CANCELLED") {
        return NextResponse.json(
          { error: `Cannot change driver on a ${existing.status.toLowerCase()} shipment.` },
          { status: 400 }
        );
      }
      if (
        !targetDriverId &&
        ["PICKED_UP", "IN_TRANSIT", "OUT_FOR_DELIVERY"].includes(existing.status)
      ) {
        return NextResponse.json(
          {
            error: `Cannot unassign a driver while shipment is ${SHIPMENT_STATUS_LABELS[existing.status]}. Reassign to another active driver instead.`,
          },
          { status: 400 }
        );
      }
    }

    let newDriver: {
      id: string;
      assignedVehicleId: string | null;
      availability: string;
      user: { id: string; name: string; role: string; isActive: boolean };
    } | null = null;

    if (isDriverChanging && targetDriverId) {
      const drv = await prisma.driver.findUnique({
        where: { id: targetDriverId },
        include: { user: { select: { id: true, name: true, role: true, isActive: true } } },
      });
      if (!drv) {
        return NextResponse.json({ error: "Selected driver not found." }, { status: 404 });
      }
      if (!drv.user.isActive || drv.user.role !== "DRIVER") {
        return NextResponse.json(
          { error: "Only active Driver accounts can be assigned to a shipment." },
          { status: 400 }
        );
      }
      if (drv.availability === "ON_LEAVE") {
        return NextResponse.json(
          { error: `${drv.user.name} is currently on leave and cannot be assigned.` },
          { status: 400 }
        );
      }
      newDriver = drv;
    }

    // Determine effective status
    let effectiveStatus: ShipmentStatus = data.status ?? existing.status;
    if (isDriverChanging && targetDriverId && existing.status === "PENDING" && (!data.status || data.status === "PENDING")) {
      effectiveStatus = "ASSIGNED";
    } else if (isDriverChanging && !targetDriverId && existing.status === "ASSIGNED" && (!data.status || data.status === "ASSIGNED")) {
      effectiveStatus = "PENDING";
    }

    if (effectiveStatus !== existing.status) {
      const isDriverAutoSync =
        (existing.status === "PENDING" && effectiveStatus === "ASSIGNED" && isDriverChanging && Boolean(targetDriverId)) ||
        (existing.status === "ASSIGNED" && effectiveStatus === "PENDING" && isDriverChanging && !targetDriverId);

      if (!isDriverAutoSync) {
        const check = validateStatusTransition({
          from: existing.status,
          to: effectiveStatus,
          role: auth.session.role,
          hasDriver: Boolean(targetDriverId),
        });
        if (!check.ok) {
          return NextResponse.json({ error: check.error }, { status: 400 });
        }
      }
    }

    const targetVehicleId =
      data.vehicleId !== undefined
        ? data.vehicleId || null
        : newDriver?.assignedVehicleId && !existing.vehicleId
          ? newDriver.assignedVehicleId
          : existing.vehicleId;

    const isVehicleChanging = targetVehicleId !== existing.vehicleId;
    if (isVehicleChanging && targetVehicleId) {
      const vehicle = await prisma.vehicle.findUnique({
        where: { id: targetVehicleId },
        select: { id: true, status: true, registrationNumber: true },
      });
      if (!vehicle) {
        return NextResponse.json({ error: "Selected vehicle not found." }, { status: 404 });
      }
      if (vehicle.status === "MAINTENANCE" || vehicle.status === "RETIRED") {
        return NextResponse.json(
          {
            error: `Vehicle ${vehicle.registrationNumber} is currently ${vehicle.status.toLowerCase()} and cannot be assigned.`,
          },
          { status: 400 }
        );
      }
    }

    const now = new Date();
    const statusChanged = effectiveStatus !== existing.status;

    const updated = await prisma.$transaction(async (tx) => {
      let lastEvent = null;
      const sh = await tx.shipment.update({
        where: { id: params.id },
        data: {
          ...(data.customerId !== undefined ? { customerId: data.customerId } : {}),
          ...(data.routeId !== undefined ? { routeId: data.routeId || null } : {}),
          ...(data.originWarehouseId !== undefined ? { originWarehouseId: data.originWarehouseId || null } : {}),
          ...(data.destWarehouseId !== undefined ? { destWarehouseId: data.destWarehouseId || null } : {}),
          ...(data.pickupAddress !== undefined ? { pickupAddress: sanitizeString(data.pickupAddress) } : {}),
          ...(data.pickupCity !== undefined ? { pickupCity: sanitizeString(data.pickupCity) } : {}),
          ...(data.pickupLat !== undefined ? { pickupLat: data.pickupLat } : {}),
          ...(data.pickupLng !== undefined ? { pickupLng: data.pickupLng } : {}),
          ...(data.deliveryAddress !== undefined ? { deliveryAddress: sanitizeString(data.deliveryAddress) } : {}),
          ...(data.deliveryCity !== undefined ? { deliveryCity: sanitizeString(data.deliveryCity) } : {}),
          ...(data.deliveryLat !== undefined ? { deliveryLat: data.deliveryLat } : {}),
          ...(data.deliveryLng !== undefined ? { deliveryLng: data.deliveryLng } : {}),
          ...(data.packageDescription !== undefined
            ? { packageDescription: sanitizeString(data.packageDescription) }
            : {}),
          ...(data.weightKg !== undefined ? { weightKg: data.weightKg } : {}),
          ...(data.dimensions !== undefined ? { dimensions: data.dimensions ? sanitizeString(data.dimensions) : null } : {}),
          ...(data.priority !== undefined ? { priority: data.priority } : {}),
          ...(data.priceUsd !== undefined ? { priceUsd: data.priceUsd } : {}),
          ...(data.notes !== undefined ? { notes: data.notes ? sanitizeString(data.notes) : null } : {}),
          driverId: targetDriverId,
          vehicleId: targetVehicleId,
          status: effectiveStatus,
          ...(data.estimatedDelivery !== undefined
            ? { estimatedDelivery: new Date(data.estimatedDelivery) }
            : {}),
          ...(effectiveStatus === "DELIVERED" && !existing.actualDelivery
            ? { actualDelivery: now }
            : {}),
        },
        include: {
          customer: { select: { id: true, name: true, email: true } },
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

      // Keep Delivery record & tracking events synchronized on driver change
      if (isDriverChanging) {
        if (targetDriverId && newDriver) {
          await tx.delivery.upsert({
            where: { shipmentId: existing.id },
            update: { driverId: targetDriverId, vehicleId: targetVehicleId, assignedAt: now },
            create: {
              shipmentId: existing.id,
              driverId: targetDriverId,
              vehicleId: targetVehicleId,
              assignedAt: now,
            },
          });
          await tx.driver.update({
            where: { id: targetDriverId },
            data: { availability: "ON_DUTY" },
          });
          if (targetVehicleId) {
            await tx.vehicle.update({
              where: { id: targetVehicleId },
              data: { status: "IN_USE" },
            });
          }
          lastEvent = await recordTrackingEvent(tx, {
            shipmentId: existing.id,
            status: effectiveStatus,
            latitude: existing.pickupLat,
            longitude: existing.pickupLng,
            locationName: existing.pickupCity,
            notes: buildTrackingNotes([
              existing.driverId
                ? `Reassigned to driver ${newDriver.user.name} (was ${existing.driver?.user.name || "previous driver"})`
                : `Assigned to driver ${newDriver.user.name}`,
              sh.vehicle ? `Vehicle: ${sh.vehicle.registrationNumber}` : null,
              `By: ${auth.session.name}`,
            ]),
            recordedAt: now,
          });
        } else if (!targetDriverId) {
          lastEvent = await recordTrackingEvent(tx, {
            shipmentId: existing.id,
            status: effectiveStatus,
            latitude: existing.pickupLat,
            longitude: existing.pickupLng,
            locationName: existing.pickupCity,
            notes: buildTrackingNotes([
              `Driver unassigned (was ${existing.driver?.user.name || "unknown"})`,
              `By: ${auth.session.name}`,
            ]),
            recordedAt: now,
          });
        }

        // Release previous driver if no remaining active shipments
        if (existing.driverId && existing.driverId !== targetDriverId) {
          const otherActive = await tx.shipment.count({
            where: {
              driverId: existing.driverId,
              id: { not: existing.id },
              status: { in: ["ASSIGNED", "PICKED_UP", "IN_TRANSIT", "OUT_FOR_DELIVERY"] },
            },
          });
          if (otherActive === 0) {
            await tx.driver.update({
              where: { id: existing.driverId },
              data: { availability: "AVAILABLE" },
            });
          }
        }
      }

      // Release previous vehicle if swapped/removed and unused elsewhere
      if (existing.vehicleId && existing.vehicleId !== targetVehicleId) {
        const otherVehicleActive = await tx.shipment.count({
          where: {
            vehicleId: existing.vehicleId,
            id: { not: existing.id },
            status: { in: ["ASSIGNED", "PICKED_UP", "IN_TRANSIT", "OUT_FOR_DELIVERY"] },
          },
        });
        if (otherVehicleActive === 0) {
          await tx.vehicle.update({
            where: { id: existing.vehicleId },
            data: { status: "AVAILABLE" },
          });
        }
      }
      if (targetVehicleId && isVehicleChanging) {
        await tx.vehicle.update({
          where: { id: targetVehicleId },
          data: { status: "IN_USE" },
        });
      }

      // Create tracking event if status changed separately from driver auto-sync
      const handledByDriverEvent =
        isDriverChanging &&
        ((existing.status === "PENDING" && effectiveStatus === "ASSIGNED") ||
          (existing.status === "ASSIGNED" && effectiveStatus === "PENDING" && !targetDriverId));

      if (statusChanged && !handledByDriverEvent) {
        const lat =
          effectiveStatus === "DELIVERED"
            ? existing.deliveryLat
            : effectiveStatus === "PICKED_UP"
              ? existing.pickupLat
              : (existing.pickupLat + existing.deliveryLat) / 2;
        const lng =
          effectiveStatus === "DELIVERED"
            ? existing.deliveryLng
            : effectiveStatus === "PICKED_UP"
              ? existing.pickupLng
              : (existing.pickupLng + existing.deliveryLng) / 2;

        lastEvent = await recordTrackingEvent(tx, {
          shipmentId: existing.id,
          status: effectiveStatus,
          latitude: lat,
          longitude: lng,
          locationName:
            effectiveStatus === "DELIVERED"
              ? existing.deliveryCity
              : effectiveStatus === "PICKED_UP"
                ? existing.pickupCity
                : `${existing.pickupCity} → ${existing.deliveryCity}`,
          notes: buildTrackingNotes([
            effectiveStatus === "DELIVERED" ? "Delivery completed" : null,
            `Status changed from ${SHIPMENT_STATUS_LABELS[existing.status]} to ${SHIPMENT_STATUS_LABELS[effectiveStatus]}`,
            `By: ${auth.session.name}`,
          ]),
          recordedAt: new Date(now.getTime() + (isDriverChanging ? 100 : 0)),
        });

        if (effectiveStatus === "PICKED_UP" && targetDriverId) {
          await tx.delivery.upsert({
            where: { shipmentId: existing.id },
            update: { pickedUpAt: now },
            create: {
              shipmentId: existing.id,
              driverId: targetDriverId,
              vehicleId: targetVehicleId,
              assignedAt: existing.createdAt,
              pickedUpAt: now,
            },
          });
        }

        if (effectiveStatus === "DELIVERED" && targetDriverId) {
          const isOnTime = now <= existing.estimatedDelivery;
          const alreadyDelivered = Boolean(existing.delivery?.deliveredAt);

          await tx.delivery.upsert({
            where: { shipmentId: existing.id },
            update: { deliveredAt: now, isOnTime },
            create: {
              shipmentId: existing.id,
              driverId: targetDriverId,
              vehicleId: targetVehicleId,
              deliveredAt: now,
              isOnTime,
            },
          });
          if (!alreadyDelivered) {
            await tx.driver.update({
              where: { id: targetDriverId },
              data: {
                totalDeliveries: { increment: 1 },
                ...(isOnTime ? { onTimeDeliveries: { increment: 1 } } : {}),
              },
            });
          }
        }

        if (effectiveStatus === "DELIVERED" || effectiveStatus === "CANCELLED") {
          if (targetDriverId) {
            const otherActive = await tx.shipment.count({
              where: {
                driverId: targetDriverId,
                id: { not: existing.id },
                status: { in: ["ASSIGNED", "PICKED_UP", "IN_TRANSIT", "OUT_FOR_DELIVERY"] },
              },
            });
            if (otherActive === 0) {
              await tx.driver.update({
                where: { id: targetDriverId },
                data: { availability: "AVAILABLE" },
              });
            }
          }
          if (targetVehicleId) {
            const otherVehicleActive = await tx.shipment.count({
              where: {
                vehicleId: targetVehicleId,
                id: { not: existing.id },
                status: { in: ["ASSIGNED", "PICKED_UP", "IN_TRANSIT", "OUT_FOR_DELIVERY"] },
              },
            });
            if (otherVehicleActive === 0) {
              await tx.vehicle.update({
                where: { id: targetVehicleId },
                data: { status: "AVAILABLE" },
              });
            }
          }
        }
      }

      return { sh, lastEvent };
    });

    await cacheDelPattern("dashboard:");
    await cacheDelPattern("analytics:");

    await logActivity({
      userId: auth.session.userId,
      action: "UPDATE_SHIPMENT",
      entity: "Shipment",
      entityId: updated.sh.id,
      details: {
        trackingCode: updated.sh.trackingCode,
        status: updated.sh.status,
        driverId: updated.sh.driverId,
      },
    });

    if (isDriverChanging && newDriver) {
      await createNotification({
        userId: newDriver.user.id,
        title: "New shipment assigned",
        message: `Shipment ${updated.sh.trackingCode} (${existing.pickupCity} → ${existing.deliveryCity}) has been assigned to you.`,
        type: "INFO",
        link: "/driver-portal",
      });
    }

    if (statusChanged) {
      await createNotification({
        userId: existing.customerId,
        title: `Shipment ${SHIPMENT_STATUS_LABELS[effectiveStatus]}`,
        message: `Shipment ${updated.sh.trackingCode} is now ${SHIPMENT_STATUS_LABELS[effectiveStatus]}.`,
        type: effectiveStatus === "DELIVERED" ? "SUCCESS" : effectiveStatus === "CANCELLED" ? "ALERT" : "INFO",
        link: `/shipments/${updated.sh.id}`,
      });
    }

    emitShipmentUpdate(updated.sh.id, {
      shipmentId: updated.sh.id,
      trackingCode: updated.sh.trackingCode,
      status: updated.sh.status,
      driverId: updated.sh.driverId,
      driverName: updated.sh.driver?.user.name || null,
      customerId: updated.sh.customerId,
      ...(updated.lastEvent
        ? {
            trackingEvent: {
              ...updated.lastEvent,
              recordedAt: updated.lastEvent.recordedAt.toISOString(),
            },
          }
        : {}),
    });
    if (isDriverChanging || effectiveStatus === "DELIVERED" || effectiveStatus === "CANCELLED") {
      emitSocketEvent("driver:availability", { updatedAt: now.toISOString() });
    }

    return NextResponse.json({ shipment: updated.sh, event: updated.lastEvent });
  } catch (err) {
    console.error("[Update Shipment]", err);
    return NextResponse.json({ error: "Failed to update shipment" }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const existing = await prisma.shipment.findUnique({ where: { id: params.id } });
  if (!existing) {
    return NextResponse.json({ error: "Shipment not found" }, { status: 404 });
  }

  // Staff can delete any; customers can only cancel/delete their own PENDING shipment
  if (!isStaff(auth.session.role)) {
    if (
      auth.session.role !== "CUSTOMER" ||
      existing.customerId !== auth.session.userId ||
      existing.status !== "PENDING"
    ) {
      return NextResponse.json(
        { error: "Forbidden: only pending own shipments can be removed" },
        { status: 403 }
      );
    }
  }

  await prisma.shipment.delete({ where: { id: params.id } });

  await cacheDelPattern("dashboard:");
  await cacheDelPattern("analytics:");

  await logActivity({
    userId: auth.session.userId,
    action: "DELETE_SHIPMENT",
    entity: "Shipment",
    entityId: params.id,
    details: { trackingCode: existing.trackingCode },
  });

  emitSocketEvent("shipment:updated", { shipmentId: params.id, deleted: true });

  return NextResponse.json({ message: "Shipment deleted successfully" });
}
