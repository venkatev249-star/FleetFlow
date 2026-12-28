import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionFromCookies } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(
  _req: NextRequest,
  { params }: { params: { code: string } }
) {
  const code = params.code.trim().toUpperCase();
  const shipment = await prisma.shipment.findUnique({
    where: { trackingCode: code },
    select: {
      id: true,
      trackingCode: true,
      customerId: true,
      status: true,
      priority: true,
      pickupCity: true,
      pickupLat: true,
      pickupLng: true,
      deliveryCity: true,
      deliveryLat: true,
      deliveryLng: true,
      estimatedDelivery: true,
      actualDelivery: true,
      packageDescription: true,
      weightKg: true,
      updatedAt: true,
      driver: {
        select: {
          user: { select: { name: true } },
        },
      },
      vehicle: {
        select: { registrationNumber: true, vehicleType: true },
      },
      trackingEvents: {
        orderBy: [{ recordedAt: "desc" }, { createdAt: "desc" }],
        take: 30,
        select: {
          id: true,
          status: true,
          latitude: true,
          longitude: true,
          locationName: true,
          speedKmh: true,
          isSimulated: true,
          recordedAt: true,
          notes: true,
        },
      },
    },
  });

  if (!shipment) {
    return NextResponse.json({ error: "No shipment found with that tracking ID" }, { status: 404 });
  }

  // Enforce ownership if signed in as CUSTOMER
  const session = await getSessionFromCookies();
  if (session?.role === "CUSTOMER" && shipment.customerId !== session.userId) {
    return NextResponse.json(
      { error: "You can only track your own shipments" },
      { status: 403 }
    );
  }

  // Strip internal customerId from public/summary lookup
  const { customerId: _ignore, ...safeShipment } = shipment;
  void _ignore;
  return NextResponse.json({ shipment: safeShipment });
}
