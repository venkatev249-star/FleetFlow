import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { computeBearing } from "@/lib/utils";
import { emitSocketEvent } from "@/lib/socket";

export async function POST(req: NextRequest) {
  const auth = await requireAuth(["SUPER_ADMIN", "ADMIN", "FLEET_MANAGER"]);
  if (auth.error) return auth.error;

  if (process.env.ENABLE_GPS_SIMULATION === "false") {
    return NextResponse.json(
      { error: "GPS simulation is disabled via environment configuration" },
      { status: 403 }
    );
  }

  const body = await req.json().catch(() => ({}));
  const action = body?.action as string | undefined;
  const g = globalThis as unknown as {
    __simRunning?: boolean;
    __startSim?: () => void;
    __stopSim?: () => void;
    __runSimTick?: () => Promise<number>;
  };

  if (action === "start") {
    if (g.__startSim) {
      g.__startSim();
      return NextResponse.json({ running: true, message: "Simulated GPS telemetry started" });
    }
    return NextResponse.json(
      { error: "Custom Socket.IO server is required for background simulation" },
      { status: 503 }
    );
  }

  if (action === "stop") {
    if (g.__stopSim) {
      g.__stopSim();
      return NextResponse.json({ running: false, message: "Simulated GPS telemetry stopped" });
    }
    return NextResponse.json({ running: false });
  }

  // Single manual simulation tick (works even without custom server timer)
  if (g.__runSimTick) {
    const updated = await g.__runSimTick();
    return NextResponse.json({
      running: Boolean(g.__simRunning),
      updatedCount: updated,
      isSimulated: true,
    });
  }

  // Fallback direct tick
  const active = await prisma.shipment.findMany({
    where: { status: { in: ["PICKED_UP", "IN_TRANSIT", "OUT_FOR_DELIVERY"] } },
    include: {
      trackingEvents: { orderBy: { recordedAt: "desc" }, take: 1 },
      vehicle: { select: { id: true, registrationNumber: true } },
      driver: { select: { id: true, user: { select: { name: true } } } },
    },
    take: 25,
  });

  let updatedCount = 0;
  for (const s of active) {
    const last = s.trackingEvents[0];
    const cLat = last ? last.latitude : s.pickupLat;
    const cLng = last ? last.longitude : s.pickupLng;
    const nextLat = Number((cLat + (s.deliveryLat - cLat) * 0.08).toFixed(5));
    const nextLng = Number((cLng + (s.deliveryLng - cLng) * 0.08).toFixed(5));
    const event = await prisma.shipmentTracking.create({
      data: {
        shipmentId: s.id,
        status: s.status,
        latitude: nextLat,
        longitude: nextLng,
        locationName: `En route to ${s.deliveryCity} (Simulated GPS)`,
        speedKmh: Math.round(60 + Math.random() * 25),
        heading: Math.round(computeBearing(cLat, cLng, nextLat, nextLng)),
        notes: "Manual simulated GPS tick",
        isSimulated: true,
      },
    });
    emitSocketEvent("fleet:location", {
      shipmentId: s.id,
      trackingCode: s.trackingCode,
      status: s.status,
      latitude: event.latitude,
      longitude: event.longitude,
      locationName: event.locationName,
      speedKmh: event.speedKmh,
      heading: event.heading,
      isSimulated: true,
      recordedAt: event.recordedAt.toISOString(),
      vehicleReg: s.vehicle?.registrationNumber ?? null,
      driverName: s.driver?.user?.name ?? null,
      trackingEvent: {
        ...event,
        recordedAt: event.recordedAt.toISOString(),
      },
    });
    updatedCount += 1;
  }

  return NextResponse.json({ running: false, updatedCount, isSimulated: true });
}
