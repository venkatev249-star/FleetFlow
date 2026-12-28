import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/rbac";
import { trackingUpdateSchema } from "@/lib/validators";
import { emitShipmentUpdate, emitSocketEvent } from "@/lib/socket";
import { sanitizeString } from "@/lib/utils";
import { buildTrackingNotes } from "@/lib/tracking";

export const dynamic = "force-dynamic";

export async function GET(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const shipment = await prisma.shipment.findUnique({
    where: { id: params.id },
    select: {
      id: true,
      trackingCode: true,
      status: true,
      customerId: true,
      driver: { select: { userId: true } },
    },
  });

  if (!shipment) {
    return NextResponse.json({ error: "Shipment not found" }, { status: 404 });
  }

  if (auth.session.role === "CUSTOMER" && shipment.customerId !== auth.session.userId) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  if (auth.session.role === "DRIVER" && shipment.driver?.userId !== auth.session.userId) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const events = await prisma.shipmentTracking.findMany({
    where: { shipmentId: shipment.id },
    orderBy: [{ recordedAt: "desc" }, { createdAt: "desc" }],
    take: 200,
  });

  return NextResponse.json({
    shipmentId: shipment.id,
    trackingCode: shipment.trackingCode,
    status: shipment.status,
    events,
  });
}

export async function POST(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const auth = await requireAuth(["SUPER_ADMIN", "ADMIN", "FLEET_MANAGER", "DRIVER"]);
  if (auth.error) return auth.error;

  try {
    const body = await req.json();
    const parsed = trackingUpdateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid tracking payload" },
        { status: 400 }
      );
    }

    const shipment = await prisma.shipment.findUnique({
      where: { id: params.id },
      include: { driver: { select: { userId: true } } },
    });
    if (!shipment) {
      return NextResponse.json({ error: "Shipment not found" }, { status: 404 });
    }

    if (auth.session.role === "DRIVER" && shipment.driver?.userId !== auth.session.userId) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    // Status transitions must go through POST /api/shipments/[id]/status so workflow rules apply.
    if (parsed.data.status && parsed.data.status !== shipment.status) {
      return NextResponse.json(
        {
          error:
            "Use the shipment status endpoint (/api/shipments/[id]/status) to change delivery status.",
        },
        { status: 400 }
      );
    }

    const event = await prisma.shipmentTracking.create({
      data: {
        shipmentId: shipment.id,
        status: shipment.status,
        latitude: parsed.data.latitude,
        longitude: parsed.data.longitude,
        locationName: sanitizeString(parsed.data.locationName),
        speedKmh: parsed.data.speedKmh,
        heading: parsed.data.heading,
        notes: buildTrackingNotes([
          parsed.data.notes ? sanitizeString(parsed.data.notes) : "Checkpoint logged",
          `By: ${auth.session.name}`,
        ]),
        isSimulated: parsed.data.isSimulated,
      },
    });

    if (shipment.vehicleId) {
      await prisma.vehicle.update({
        where: { id: shipment.vehicleId },
        data: { currentLat: event.latitude, currentLng: event.longitude },
      });
    }
    if (shipment.driverId) {
      await prisma.driver.update({
        where: { id: shipment.driverId },
        data: { currentLat: event.latitude, currentLng: event.longitude },
      });
    }

    const payload = {
      shipmentId: shipment.id,
      trackingCode: shipment.trackingCode,
      status: event.status,
      latitude: event.latitude,
      longitude: event.longitude,
      locationName: event.locationName,
      speedKmh: event.speedKmh,
      heading: event.heading,
      isSimulated: event.isSimulated,
      recordedAt: event.recordedAt.toISOString(),
      trackingEvent: {
        ...event,
        recordedAt: event.recordedAt.toISOString(),
      },
    };

    emitShipmentUpdate(shipment.id, payload);
    emitSocketEvent("fleet:location", payload);

    return NextResponse.json({ event }, { status: 201 });
  } catch (err) {
    console.error("[Add Tracking]", err);
    return NextResponse.json({ error: "Failed to record tracking update" }, { status: 500 });
  }
}
