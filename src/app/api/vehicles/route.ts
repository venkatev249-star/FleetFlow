import { NextRequest, NextResponse } from "next/server";
import type { Prisma, VehicleStatus, VehicleType } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/rbac";
import { createVehicleSchema } from "@/lib/validators";
import { cacheDelPattern } from "@/lib/redis";
import { logActivity } from "@/lib/activity";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const auth = await requireAuth(["SUPER_ADMIN", "ADMIN", "FLEET_MANAGER"]);
  if (auth.error) return auth.error;

  const { searchParams } = new URL(req.url);
  const search = searchParams.get("search")?.trim() || "";
  const status = searchParams.get("status")?.trim() || "";
  const type = searchParams.get("type")?.trim() || "";

  const where: Prisma.VehicleWhereInput = {};
  if (search) {
    where.OR = [
      { registrationNumber: { contains: search, mode: "insensitive" } },
      { make: { contains: search, mode: "insensitive" } },
      { model: { contains: search, mode: "insensitive" } },
    ];
  }
  if (status && status !== "ALL") {
    where.status = status as VehicleStatus;
  }
  if (type && type !== "ALL") {
    where.vehicleType = type as VehicleType;
  }

  const vehicles = await prisma.vehicle.findMany({
    where,
    include: {
      driver: {
        select: {
          id: true,
          availability: true,
          user: { select: { name: true, email: true } },
        },
      },
      maintenanceRecords: {
        orderBy: { scheduledDate: "desc" },
        take: 3,
      },
      _count: { select: { shipments: true, maintenanceRecords: true } },
    },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json({ vehicles });
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth(["SUPER_ADMIN", "ADMIN", "FLEET_MANAGER"]);
  if (auth.error) return auth.error;

  try {
    const body = await req.json();
    const parsed = createVehicleSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid vehicle data" },
        { status: 400 }
      );
    }

    const exists = await prisma.vehicle.findUnique({
      where: { registrationNumber: parsed.data.registrationNumber },
    });
    if (exists) {
      return NextResponse.json(
        { error: "A vehicle with this registration number already exists" },
        { status: 409 }
      );
    }

    const v = parsed.data;
    const vehicle = await prisma.vehicle.create({
      data: {
        registrationNumber: v.registrationNumber,
        vehicleType: v.vehicleType,
        make: v.make,
        model: v.model,
        year: v.year,
        capacityKg: v.capacityKg,
        fuelType: v.fuelType,
        fuelLevelPct: v.fuelLevelPct,
        mileageKm: v.mileageKm,
        status: v.status,
        lastServiceDate: v.lastServiceDate ? new Date(v.lastServiceDate) : null,
        nextServiceDate: v.nextServiceDate ? new Date(v.nextServiceDate) : null,
        notes: v.notes || null,
      },
    });

    await cacheDelPattern("dashboard:");
    await cacheDelPattern("analytics:");

    await logActivity({
      userId: auth.session.userId,
      action: "CREATE_VEHICLE",
      entity: "Vehicle",
      entityId: vehicle.id,
      details: { registrationNumber: vehicle.registrationNumber },
    });

    return NextResponse.json({ vehicle }, { status: 201 });
  } catch (err) {
    console.error("[Create Vehicle]", err);
    return NextResponse.json({ error: "Failed to add vehicle" }, { status: 500 });
  }
}
