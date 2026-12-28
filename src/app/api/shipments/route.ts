import { NextRequest, NextResponse } from "next/server";
import type { Prisma, ShipmentPriority, ShipmentStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireAuth, isStaff } from "@/lib/rbac";
import { createShipmentSchema } from "@/lib/validators";
import { generateTrackingCode, haversineDistanceKm, sanitizeString } from "@/lib/utils";
import { cacheDelPattern } from "@/lib/redis";
import { createNotification, logActivity, notifyStaff } from "@/lib/activity";
import { emitSocketEvent } from "@/lib/socket";
import { buildTrackingNotes, recordTrackingEvent } from "@/lib/tracking";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const { searchParams } = new URL(req.url);
  const search = searchParams.get("search")?.trim() || "";
  const status = searchParams.get("status")?.trim() || "";
  const priority = searchParams.get("priority")?.trim() || "";
  const page = Math.max(1, Number(searchParams.get("page") || 1));
  const limit = Math.min(100, Math.max(1, Number(searchParams.get("limit") || 15)));

  const where: Prisma.ShipmentWhereInput = {};

  // Role-based data scoping
  if (auth.session.role === "CUSTOMER") {
    where.customerId = auth.session.userId;
  } else if (auth.session.role === "DRIVER") {
    const driver = await prisma.driver.findUnique({
      where: { userId: auth.session.userId },
      select: { id: true },
    });
    if (!driver) {
      return NextResponse.json({
        shipments: [],
        pagination: { page, limit, total: 0, totalPages: 0 },
      });
    }
    where.driverId = driver.id;
  }

  if (search) {
    where.OR = [
      { trackingCode: { contains: search, mode: "insensitive" } },
      { pickupCity: { contains: search, mode: "insensitive" } },
      { deliveryCity: { contains: search, mode: "insensitive" } },
      { packageDescription: { contains: search, mode: "insensitive" } },
      { customer: { name: { contains: search, mode: "insensitive" } } },
    ];
  }

  if (status && status !== "ALL") {
    where.status = status as ShipmentStatus;
  }

  if (priority && priority !== "ALL") {
    where.priority = priority as ShipmentPriority;
  }

  const [shipments, total] = await Promise.all([
    prisma.shipment.findMany({
      where,
      include: {
        customer: { select: { id: true, name: true, email: true, company: true } },
        driver: {
          select: {
            id: true,
            licenseNumber: true,
            availability: true,
            user: { select: { id: true, name: true, email: true, phone: true, role: true, isActive: true } },
          },
        },
        vehicle: {
          select: { id: true, registrationNumber: true, vehicleType: true, make: true, model: true },
        },
        route: { select: { id: true, code: true, name: true, distanceKm: true } },
        trackingEvents: {
          orderBy: [{ recordedAt: "desc" }, { createdAt: "desc" }],
          take: 10,
        },
        _count: {
          select: { trackingEvents: true },
        },
      },
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.shipment.count({ where }),
  ]);

  return NextResponse.json({
    shipments,
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth(["SUPER_ADMIN", "ADMIN", "FLEET_MANAGER", "CUSTOMER"]);
  if (auth.error) return auth.error;

  try {
    const body = await req.json();
    const parsed = createShipmentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid shipment data" },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const customerId =
      auth.session.role === "CUSTOMER"
        ? auth.session.userId
        : data.customerId || auth.session.userId;

    const estimatedDeliveryDate = new Date(data.estimatedDelivery);
    if (Number.isNaN(estimatedDeliveryDate.getTime())) {
      return NextResponse.json(
        { error: "Enter a valid estimated delivery date." },
        { status: 400 }
      );
    }

    if (auth.session.role !== "CUSTOMER" && data.customerId) {
      const customerExists = await prisma.user.findUnique({
        where: { id: data.customerId },
        select: { id: true, isActive: true },
      });
      if (!customerExists) {
        return NextResponse.json(
          { error: "Selected customer account was not found." },
          { status: 404 }
        );
      }
    }

    const canAssign = isStaff(auth.session.role);
    let assignedDriver: {
      id: string;
      assignedVehicleId: string | null;
      user: { id: string; name: string; role: string; isActive: boolean };
    } | null = null;
    let assignedVehicleId: string | null = null;

    if (canAssign && data.driverId) {
      const driver = await prisma.driver.findUnique({
        where: { id: data.driverId },
        include: {
          user: { select: { id: true, name: true, role: true, isActive: true } },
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
      assignedDriver = driver;
      assignedVehicleId = data.vehicleId || driver.assignedVehicleId || null;
    } else if (canAssign && data.vehicleId) {
      assignedVehicleId = data.vehicleId;
    }

    if (assignedVehicleId) {
      const vehicle = await prisma.vehicle.findUnique({
        where: { id: assignedVehicleId },
        select: { id: true, status: true, registrationNumber: true },
      });
      if (!vehicle) {
        return NextResponse.json({ error: "Selected vehicle was not found." }, { status: 404 });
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

    // Auto-calculate estimated price if omitted
    const distance = haversineDistanceKm(
      data.pickupLat,
      data.pickupLng,
      data.deliveryLat,
      data.deliveryLng
    );
    const priorityMultiplier =
      data.priority === "URGENT"
        ? 1.75
        : data.priority === "HIGH"
          ? 1.35
          : data.priority === "LOW"
            ? 0.9
            : 1;
    const computedPrice = Math.max(
      120,
      Math.round((distance * 1.15 + data.weightKg * 0.25) * priorityMultiplier)
    );

    const initialStatus: ShipmentStatus = assignedDriver ? "ASSIGNED" : "PENDING";

    // Generate unique tracking code
    let trackingCode = generateTrackingCode();
    for (let i = 0; i < 5; i++) {
      const exists = await prisma.shipment.findUnique({ where: { trackingCode } });
      if (!exists) break;
      trackingCode = generateTrackingCode();
    }

    const now = new Date();

    const shipment = await prisma.$transaction(async (tx) => {
      const created = await tx.shipment.create({
        data: {
          trackingCode,
          customerId,
          createdById: auth.session.userId,
          driverId: assignedDriver?.id || null,
          vehicleId: assignedVehicleId,
          routeId: canAssign ? data.routeId || null : null,
          originWarehouseId: data.originWarehouseId || null,
          destWarehouseId: data.destWarehouseId || null,
          pickupAddress: sanitizeString(data.pickupAddress),
          pickupCity: sanitizeString(data.pickupCity),
          pickupLat: data.pickupLat,
          pickupLng: data.pickupLng,
          deliveryAddress: sanitizeString(data.deliveryAddress),
          deliveryCity: sanitizeString(data.deliveryCity),
          deliveryLat: data.deliveryLat,
          deliveryLng: data.deliveryLng,
          packageDescription: sanitizeString(data.packageDescription),
          weightKg: data.weightKg,
          dimensions: data.dimensions ? sanitizeString(data.dimensions) : null,
          priority: data.priority,
          status: initialStatus,
          estimatedDelivery: estimatedDeliveryDate,
          priceUsd: data.priceUsd ?? computedPrice,
          notes: data.notes ? sanitizeString(data.notes) : null,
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

      // Always record the Shipment Created event
      await recordTrackingEvent(tx, {
        shipmentId: created.id,
        status: "PENDING",
        latitude: data.pickupLat,
        longitude: data.pickupLng,
        locationName: sanitizeString(data.pickupCity),
        notes: buildTrackingNotes([
          `Shipment created by ${auth.session.name}`,
          `${data.pickupCity} → ${data.deliveryCity}`,
          `Priority: ${data.priority}`,
        ]),
        isSimulated: false,
        recordedAt: now,
      });

      if (assignedDriver) {
        await tx.delivery.upsert({
          where: { shipmentId: created.id },
          update: { driverId: assignedDriver.id, vehicleId: assignedVehicleId },
          create: {
            shipmentId: created.id,
            driverId: assignedDriver.id,
            vehicleId: assignedVehicleId,
            assignedAt: now,
          },
        });

        await tx.driver.update({
          where: { id: assignedDriver.id },
          data: { availability: "ON_DUTY" },
        });

        if (assignedVehicleId) {
          await tx.vehicle.update({
            where: { id: assignedVehicleId },
            data: { status: "IN_USE" },
          });
        }

        // Record separate Driver Assigned event with deterministic timestamp ordering
        await recordTrackingEvent(tx, {
          shipmentId: created.id,
          status: "ASSIGNED",
          latitude: data.pickupLat,
          longitude: data.pickupLng,
          locationName: sanitizeString(data.pickupCity),
          notes: buildTrackingNotes([
            `Assigned to driver ${assignedDriver.user.name}`,
            created.vehicle ? `Vehicle: ${created.vehicle.registrationNumber}` : null,
            `By: ${auth.session.name}`,
          ]),
          isSimulated: false,
          recordedAt: new Date(now.getTime() + 100),
        });
      }

      return created;
    });

    await cacheDelPattern("dashboard:");
    await cacheDelPattern("analytics:");

    await logActivity({
      userId: auth.session.userId,
      action: "CREATE_SHIPMENT",
      entity: "Shipment",
      entityId: shipment.id,
      details: {
        trackingCode: shipment.trackingCode,
        status: shipment.status,
        driverId: shipment.driverId,
        driverName: shipment.driver?.user.name || null,
      },
    });

    if (shipment.driver?.user?.id) {
      await createNotification({
        userId: shipment.driver.user.id,
        title: "New delivery assigned",
        message: `Shipment ${shipment.trackingCode} (${shipment.pickupCity} → ${shipment.deliveryCity}) has been assigned to you.`,
        type: "INFO",
        link: "/driver-portal",
      });
    }

    if (auth.session.role === "CUSTOMER") {
      await notifyStaff({
        title: "New customer shipment request",
        message: `${auth.session.name} requested shipment ${shipment.trackingCode} to ${shipment.deliveryCity}.`,
        type: "INFO",
        link: `/shipments/${shipment.id}`,
      });
    }

    emitSocketEvent("shipment:created", {
      id: shipment.id,
      shipmentId: shipment.id,
      trackingCode: shipment.trackingCode,
      status: shipment.status,
      driverId: shipment.driverId,
      driverName: shipment.driver?.user.name || null,
      customerId: shipment.customerId,
    });
    if (shipment.driverId) {
      emitSocketEvent("driver:availability", {
        driverId: shipment.driverId,
        availability: "ON_DUTY",
      });
    }

    return NextResponse.json({ shipment }, { status: 201 });
  } catch (err) {
    console.error("[Create Shipment]", err);
    return NextResponse.json({ error: "Failed to create shipment" }, { status: 500 });
  }
}
