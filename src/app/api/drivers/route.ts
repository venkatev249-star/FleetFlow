import { NextRequest, NextResponse } from "next/server";
import type { DriverAvailability, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { hashPassword } from "@/lib/auth";
import { requireAuth } from "@/lib/rbac";
import { createDriverSchema } from "@/lib/validators";
import { cacheDelPattern } from "@/lib/redis";
import { logActivity } from "@/lib/activity";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const auth = await requireAuth(["SUPER_ADMIN", "ADMIN", "FLEET_MANAGER"]);
  if (auth.error) return auth.error;

  const { searchParams } = new URL(req.url);
  const search = searchParams.get("search")?.trim() || "";
  const availability = searchParams.get("availability")?.trim() || "";
  const activeOnly = searchParams.get("activeOnly") === "true";
  const assignable = searchParams.get("assignable") === "true";
  const includeAllRoles = searchParams.get("includeAllRoles") === "true";

  const where: Prisma.DriverWhereInput = {};
  const userFilter: Prisma.UserWhereInput = {};

  // Ensure Drivers list stays consistent with actual DRIVER role accounts
  if (!includeAllRoles) {
    userFilter.role = "DRIVER";
  }
  if (activeOnly || assignable) {
    userFilter.isActive = true;
  }

  if (search) {
    where.OR = [
      { licenseNumber: { contains: search, mode: "insensitive" } },
      { user: { name: { contains: search, mode: "insensitive" } } },
      { user: { email: { contains: search, mode: "insensitive" } } },
    ];
  }
  if (availability && availability !== "ALL") {
    where.availability = availability as DriverAvailability;
  } else if (assignable) {
    where.availability = { in: ["AVAILABLE", "ON_DUTY"] };
  }

  if (Object.keys(userFilter).length > 0) {
    where.user = userFilter;
  }

  const drivers = await prisma.driver.findMany({
    where,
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
        },
      },
      assignedVehicle: {
        select: {
          id: true,
          registrationNumber: true,
          make: true,
          model: true,
          vehicleType: true,
          status: true,
        },
      },
      _count: {
        select: {
          shipments: true,
          deliveries: true,
        },
      },
    },
    orderBy: [{ user: { isActive: "desc" } }, { createdAt: "desc" }],
  });

  return NextResponse.json({ drivers });
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth(["SUPER_ADMIN", "ADMIN", "FLEET_MANAGER"]);
  if (auth.error) return auth.error;

  try {
    const body = await req.json();
    const parsed = createDriverSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid driver details" },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const existingEmail = await prisma.user.findUnique({ where: { email: d.email } });
    if (existingEmail) {
      return NextResponse.json(
        { error: "A user with this email already exists" },
        { status: 409 }
      );
    }

    const existingLicense = await prisma.driver.findUnique({
      where: { licenseNumber: d.licenseNumber.toUpperCase() },
    });
    if (existingLicense) {
      return NextResponse.json(
        { error: "A driver with this license number already exists" },
        { status: 409 }
      );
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

    const passwordHash = await hashPassword(d.password || "Driver@1234");

    const driver = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          name: d.name,
          email: d.email,
          phone: d.phone || null,
          passwordHash,
          role: "DRIVER",
          isActive: true,
        },
      });

      // Release vehicle if previously assigned to another driver
      if (d.assignedVehicleId) {
        await tx.driver.updateMany({
          where: { assignedVehicleId: d.assignedVehicleId },
          data: { assignedVehicleId: null },
        });
      }

      return tx.driver.create({
        data: {
          userId: user.id,
          licenseNumber: d.licenseNumber.toUpperCase(),
          licenseClass: d.licenseClass,
          licenseExpiry: new Date(d.licenseExpiry),
          experienceYears: d.experienceYears,
          availability: d.availability,
          address: d.address || null,
          emergencyContact: d.emergencyContact || null,
          assignedVehicleId: d.assignedVehicleId || null,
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
      action: "CREATE_DRIVER",
      entity: "Driver",
      entityId: driver.id,
      details: { name: driver.user.name, licenseNumber: driver.licenseNumber },
    });

    return NextResponse.json({ driver }, { status: 201 });
  } catch (err) {
    console.error("[Create Driver]", err);
    return NextResponse.json({ error: "Failed to create driver" }, { status: 500 });
  }
}
