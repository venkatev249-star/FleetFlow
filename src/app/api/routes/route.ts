import { NextRequest, NextResponse } from "next/server";
import type { Prisma, RouteStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/rbac";
import { createRouteSchema } from "@/lib/validators";
import { generateCode, haversineDistanceKm } from "@/lib/utils";
import { logActivity } from "@/lib/activity";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const auth = await requireAuth(["SUPER_ADMIN", "ADMIN", "FLEET_MANAGER", "DRIVER"]);
  if (auth.error) return auth.error;

  const { searchParams } = new URL(req.url);
  const status = searchParams.get("status")?.trim() || "";
  const where: Prisma.RouteWhereInput = {};

  if (auth.session.role === "DRIVER") {
    const drv = await prisma.driver.findUnique({ where: { userId: auth.session.userId } });
    if (!drv) return NextResponse.json({ routes: [] });
    where.driverId = drv.id;
  }
  if (status && status !== "ALL") {
    where.status = status as RouteStatus;
  }

  const routes = await prisma.route.findMany({
    where,
    include: {
      driver: { select: { id: true, user: { select: { name: true } } } },
      vehicle: { select: { id: true, registrationNumber: true, vehicleType: true } },
      _count: { select: { shipments: true } },
    },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json({ routes });
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth(["SUPER_ADMIN", "ADMIN", "FLEET_MANAGER"]);
  if (auth.error) return auth.error;

  try {
    const body = await req.json();
    const parsed = createRouteSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid route data" },
        { status: 400 }
      );
    }

    const r = parsed.data;
    const distanceKm =
      r.distanceKm ?? haversineDistanceKm(r.originLat, r.originLng, r.destinationLat, r.destinationLng);
    const estimatedMinutes = r.estimatedMinutes ?? Math.max(30, Math.round((distanceKm / 78) * 60));

    const route = await prisma.route.create({
      data: {
        code: (r.code || generateCode("RT")).toUpperCase(),
        name: r.name,
        originName: r.originName,
        originLat: r.originLat,
        originLng: r.originLng,
        destinationName: r.destinationName,
        destinationLat: r.destinationLat,
        destinationLng: r.destinationLng,
        distanceKm,
        estimatedMinutes,
        waypoints: r.waypoints ?? [
          { lat: r.originLat, lng: r.originLng, name: r.originName },
          { lat: r.destinationLat, lng: r.destinationLng, name: r.destinationName },
        ],
        status: r.status,
        driverId: r.driverId || null,
        vehicleId: r.vehicleId || null,
        startedAt: r.status === "ACTIVE" ? new Date() : null,
        notes: r.notes || null,
      },
      include: {
        driver: { select: { id: true, user: { select: { name: true } } } },
        vehicle: { select: { id: true, registrationNumber: true } },
      },
    });

    await logActivity({
      userId: auth.session.userId,
      action: "CREATE_ROUTE",
      entity: "Route",
      entityId: route.id,
      details: { code: route.code, name: route.name },
    });

    return NextResponse.json({ route }, { status: 201 });
  } catch (err) {
    console.error("[Create Route]", err);
    return NextResponse.json({ error: "Failed to create route" }, { status: 500 });
  }
}
