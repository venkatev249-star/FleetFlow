import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/rbac";
import { cacheGet, cacheSet } from "@/lib/redis";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const auth = await requireAuth(["SUPER_ADMIN", "ADMIN", "FLEET_MANAGER"]);
  if (auth.error) return auth.error;

  const { searchParams } = new URL(req.url);
  const days = Math.max(7, Math.min(365, Number(searchParams.get("days") || 180)));
  const cacheKey = `dashboard:stats:${days}`;

  const cached = await cacheGet<Record<string, unknown>>(cacheKey);
  if (cached) {
    return NextResponse.json({ ...cached, cached: true });
  }

  const since = new Date(Date.now() - days * 24 * 3600 * 1000);

  const [
    totalShipments,
    activeDeliveries,
    pendingOrders,
    completedDeliveries,
    cancelledShipments,
    availableDrivers,
    totalDrivers,
    totalVehicles,
    vehiclesInUse,
    maintenanceVehicles,
    revenueAgg,
    shipmentsInRange,
    recentActivities,
    recentShipments,
    warehouses,
    openFeedbacks,
  ] = await Promise.all([
    prisma.shipment.count(),
    prisma.shipment.count({
      where: { status: { in: ["ASSIGNED", "PICKED_UP", "IN_TRANSIT", "OUT_FOR_DELIVERY"] } },
    }),
    prisma.shipment.count({ where: { status: "PENDING" } }),
    prisma.shipment.count({ where: { status: "DELIVERED" } }),
    prisma.shipment.count({ where: { status: "CANCELLED" } }),
    prisma.driver.count({
      where: { availability: "AVAILABLE", user: { role: "DRIVER", isActive: true } },
    }),
    prisma.driver.count({
      where: { user: { role: "DRIVER", isActive: true } },
    }),
    prisma.vehicle.count(),
    prisma.vehicle.count({ where: { status: "IN_USE" } }),
    prisma.vehicle.count({ where: { status: "MAINTENANCE" } }),
    prisma.shipment.aggregate({
      where: { status: { not: "CANCELLED" }, createdAt: { gte: since } },
      _sum: { priceUsd: true },
    }),
    prisma.shipment.findMany({
      where: { createdAt: { gte: since } },
      select: {
        createdAt: true,
        status: true,
        priceUsd: true,
        estimatedDelivery: true,
        actualDelivery: true,
      },
      orderBy: { createdAt: "asc" },
    }),
    prisma.activityLog.findMany({
      include: { user: { select: { name: true, role: true } } },
      orderBy: { createdAt: "desc" },
      take: 8,
    }),
    prisma.shipment.findMany({
      include: {
        customer: { select: { name: true, company: true } },
        driver: { select: { user: { select: { name: true } } } },
        vehicle: { select: { registrationNumber: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 6,
    }),
    prisma.warehouse.findMany({
      select: { id: true, name: true, code: true, capacityUnits: true, occupiedUnits: true, status: true },
    }),
    prisma.feedback.findMany({
      include: { user: { select: { name: true } }, shipment: { select: { trackingCode: true } } },
      orderBy: { createdAt: "desc" },
      take: 5,
    }),
  ]);

  // Build monthly time series from actual DB rows
  const monthlyMap = new Map<
    string,
    { month: string; shipments: number; delivered: number; revenue: number; pending: number }
  >();
  for (let i = 5; i >= 0; i--) {
    const d = new Date();
    d.setDate(1);
    d.setMonth(d.getMonth() - i);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const label = d.toLocaleDateString("en-US", { month: "short", year: "2-digit" });
    monthlyMap.set(key, { month: label, shipments: 0, delivered: 0, revenue: 0, pending: 0 });
  }

  let onTimeDelivered = 0;
  let totalDeliveredWithActual = 0;
  const statusCounts: Record<string, number> = {};

  for (const s of shipmentsInRange) {
    statusCounts[s.status] = (statusCounts[s.status] || 0) + 1;
    const key = `${s.createdAt.getFullYear()}-${String(s.createdAt.getMonth() + 1).padStart(2, "0")}`;
    const bucket = monthlyMap.get(key);
    if (bucket) {
      bucket.shipments += 1;
      if (s.status === "DELIVERED") bucket.delivered += 1;
      if (s.status === "PENDING") bucket.pending += 1;
      if (s.status !== "CANCELLED") bucket.revenue += Math.round(s.priceUsd);
    }
    if (s.status === "DELIVERED" && s.actualDelivery) {
      totalDeliveredWithActual += 1;
      if (s.actualDelivery <= s.estimatedDelivery) onTimeDelivered += 1;
    }
  }

  const onTimeRate =
    totalDeliveredWithActual > 0
      ? Math.round((onTimeDelivered / totalDeliveredWithActual) * 100)
      : 100;

  const statusBreakdown = Object.entries(statusCounts).map(([status, count]) => ({
    status,
    count,
  }));

  const payload = {
    kpis: {
      totalShipments,
      activeDeliveries,
      availableDrivers,
      totalDrivers,
      totalVehicles,
      vehiclesInUse,
      maintenanceVehicles,
      pendingOrders,
      completedDeliveries,
      cancelledShipments,
      totalRevenue: Math.round(revenueAgg._sum.priceUsd || 0),
      onTimeRate,
    },
    monthlySeries: Array.from(monthlyMap.values()),
    statusBreakdown,
    recentActivities,
    recentShipments,
    warehouses,
    recentFeedback: openFeedbacks,
  };

  await cacheSet(cacheKey, payload, 30);
  return NextResponse.json({ ...payload, cached: false });
}
