import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/rbac";
import { getSocketStatus } from "@/lib/socket";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const where: Prisma.ShipmentWhereInput = {
    status: { in: ["ASSIGNED", "PICKED_UP", "IN_TRANSIT", "OUT_FOR_DELIVERY"] },
  };

  if (auth.session.role === "CUSTOMER") {
    where.customerId = auth.session.userId;
  } else if (auth.session.role === "DRIVER") {
    const driver = await prisma.driver.findUnique({
      where: { userId: auth.session.userId },
      select: { id: true },
    });
    if (!driver) {
      return NextResponse.json({ shipments: [], realtime: getSocketStatus() });
    }
    where.driverId = driver.id;
  }

  const shipments = await prisma.shipment.findMany({
    where,
    include: {
      customer: { select: { id: true, name: true } },
      driver: {
        select: {
          id: true,
          availability: true,
          user: { select: { name: true, phone: true, isActive: true } },
        },
      },
      vehicle: {
        select: {
          id: true,
          registrationNumber: true,
          vehicleType: true,
          make: true,
          model: true,
          fuelLevelPct: true,
        },
      },
      trackingEvents: {
        orderBy: [{ recordedAt: "desc" }, { createdAt: "desc" }],
        take: 25,
      },
      _count: {
        select: { trackingEvents: true },
      },
    },
    orderBy: { updatedAt: "desc" },
  });

  return NextResponse.json({
    shipments,
    realtime: getSocketStatus(),
  });
}
