import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/rbac";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireAuth(["DRIVER"]);
  if (auth.error) return auth.error;

  const driver = await prisma.driver.findUnique({
    where: { userId: auth.session.userId },
    include: {
      assignedVehicle: true,
      user: { select: { id: true, name: true, email: true, phone: true, isActive: true } },
    },
  });

  if (!driver) {
    return NextResponse.json({ driver: null, activeShipments: [], history: [] });
  }

  const [activeShipments, history] = await Promise.all([
    prisma.shipment.findMany({
      where: {
        driverId: driver.id,
        // Show every non-terminal shipment assigned to this driver
        // so none can ever be hidden if status is still PENDING.
        status: { notIn: ["DELIVERED", "CANCELLED"] },
      },
      include: {
        customer: { select: { name: true, phone: true, company: true } },
        vehicle: { select: { registrationNumber: true, make: true, model: true } },
        route: { select: { code: true, name: true, distanceKm: true, estimatedMinutes: true } },
        trackingEvents: {
          orderBy: [{ recordedAt: "desc" }, { createdAt: "desc" }],
          take: 25,
        },
        _count: { select: { trackingEvents: true } },
      },
      orderBy: { estimatedDelivery: "asc" },
    }),
    prisma.shipment.findMany({
      where: {
        driverId: driver.id,
        status: { in: ["DELIVERED", "CANCELLED"] },
      },
      include: {
        customer: { select: { name: true, company: true } },
        delivery: { select: { deliveredAt: true, isOnTime: true, recipientName: true, proofNotes: true, rating: true } },
        trackingEvents: {
          orderBy: [{ recordedAt: "desc" }, { createdAt: "desc" }],
          take: 25,
        },
        _count: { select: { trackingEvents: true } },
      },
      orderBy: { updatedAt: "desc" },
      take: 30,
    }),
  ]);

  return NextResponse.json({ driver, activeShipments, history });
}
