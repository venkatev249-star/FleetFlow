import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/rbac";
import { cacheGet, cacheSet } from "@/lib/redis";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const auth = await requireAuth(["SUPER_ADMIN", "ADMIN", "FLEET_MANAGER"]);
  if (auth.error) return auth.error;

  const { searchParams } = new URL(req.url);
  const fromParam = searchParams.get("from");
  const toParam = searchParams.get("to");
  const months = Math.max(1, Math.min(24, Number(searchParams.get("months") || 6)));

  const fromDate = fromParam
    ? new Date(fromParam)
    : new Date(new Date().setMonth(new Date().getMonth() - months));
  const toDate = toParam ? new Date(`${toParam}T23:59:59.999Z`) : new Date();

  const cacheKey = `analytics:${fromDate.toISOString().slice(0, 10)}:${toDate.toISOString().slice(0, 10)}`;
  const cached = await cacheGet<Record<string, unknown>>(cacheKey);
  if (cached) return NextResponse.json({ ...cached, cached: true });

  const [shipments, drivers, vehicles, warehouses] = await Promise.all([
    prisma.shipment.findMany({
      where: { createdAt: { gte: fromDate, lte: toDate } },
      select: {
        id: true,
        status: true,
        priority: true,
        priceUsd: true,
        weightKg: true,
        createdAt: true,
        estimatedDelivery: true,
        actualDelivery: true,
      },
      orderBy: { createdAt: "asc" },
    }),
    prisma.driver.findMany({
      where: { user: { role: "DRIVER" } },
      include: { user: { select: { name: true } } },
      orderBy: { totalDeliveries: "desc" },
    }),
    prisma.vehicle.findMany({
      select: {
        id: true,
        registrationNumber: true,
        vehicleType: true,
        status: true,
        fuelType: true,
        mileageKm: true,
        _count: { select: { shipments: true } },
      },
    }),
    prisma.warehouse.findMany({
      include: {
        _count: { select: { incomingShipments: true, outgoingShipments: true, inventory: true } },
      },
    }),
  ]);

  const monthlyMap = new Map<
    string,
    { month: string; total: number; delivered: number; pending: number; cancelled: number; revenue: number }
  >();

  for (let i = Math.min(months, 12) - 1; i >= 0; i--) {
    const d = new Date(toDate);
    d.setDate(1);
    d.setMonth(d.getMonth() - i);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    monthlyMap.set(key, {
      month: d.toLocaleDateString("en-US", { month: "short", year: "2-digit" }),
      total: 0,
      delivered: 0,
      pending: 0,
      cancelled: 0,
      revenue: 0,
    });
  }

  let deliveredCount = 0;
  let onTimeCount = 0;
  let pendingCount = 0;
  let activeCount = 0;
  let totalRevenue = 0;

  for (const s of shipments) {
    const key = `${s.createdAt.getFullYear()}-${String(s.createdAt.getMonth() + 1).padStart(2, "0")}`;
    let b = monthlyMap.get(key);
    if (!b) {
      b = {
        month: s.createdAt.toLocaleDateString("en-US", { month: "short", year: "2-digit" }),
        total: 0,
        delivered: 0,
        pending: 0,
        cancelled: 0,
        revenue: 0,
      };
      monthlyMap.set(key, b);
    }
    b.total += 1;
    if (s.status === "DELIVERED") {
      b.delivered += 1;
      deliveredCount += 1;
      if (!s.actualDelivery || s.actualDelivery <= s.estimatedDelivery) onTimeCount += 1;
    } else if (s.status === "PENDING") {
      b.pending += 1;
      pendingCount += 1;
    } else if (s.status === "CANCELLED") {
      b.cancelled += 1;
    } else {
      activeCount += 1;
    }
    if (s.status !== "CANCELLED") {
      b.revenue += Math.round(s.priceUsd);
      totalRevenue += s.priceUsd;
    }
  }

  const deliverySuccessRate =
    shipments.length > 0 ? Math.round((deliveredCount / shipments.length) * 100) : 0;
  const onTimeRate = deliveredCount > 0 ? Math.round((onTimeCount / deliveredCount) * 100) : 100;

  const driverPerformance = drivers.map((d) => ({
    id: d.id,
    name: d.user.name,
    rating: d.rating,
    totalDeliveries: d.totalDeliveries,
    onTimeDeliveries: d.onTimeDeliveries,
    onTimeRate: d.totalDeliveries > 0 ? Math.round((d.onTimeDeliveries / d.totalDeliveries) * 100) : 100,
    availability: d.availability,
  }));

  const vehicleStatusMap = new Map<string, number>();
  for (const v of vehicles) {
    vehicleStatusMap.set(v.status, (vehicleStatusMap.get(v.status) || 0) + 1);
  }
  const vehicleUtilization = Array.from(vehicleStatusMap.entries()).map(([status, count]) => ({
    status,
    count,
  }));

  const vehicleUsage = vehicles.map((v) => ({
    registrationNumber: v.registrationNumber,
    vehicleType: v.vehicleType,
    shipments: v._count.shipments,
    mileageKm: Math.round(v.mileageKm),
    status: v.status,
  }));

  const warehousePerformance = warehouses.map((w) => ({
    code: w.code,
    name: w.name,
    utilizationPct: w.capacityUnits > 0 ? Math.round((w.occupiedUnits / w.capacityUnits) * 100) : 0,
    occupiedUnits: w.occupiedUnits,
    capacityUnits: w.capacityUnits,
    incoming: w._count.incomingShipments,
    outgoing: w._count.outgoingShipments,
    skus: w._count.inventory,
  }));

  const payload = {
    summary: {
      totalShipments: shipments.length,
      deliveredCount,
      pendingCount,
      activeCount,
      deliverySuccessRate,
      onTimeRate,
      totalRevenue: Math.round(totalRevenue),
      avgOrderValue: shipments.length > 0 ? Math.round(totalRevenue / shipments.length) : 0,
    },
    monthlySeries: Array.from(monthlyMap.values()),
    driverPerformance,
    vehicleUtilization,
    vehicleUsage,
    warehousePerformance,
    pendingVsCompleted: [
      { name: "Completed", value: deliveredCount },
      { name: "Active", value: activeCount },
      { name: "Pending", value: pendingCount },
    ],
  };

  await cacheSet(cacheKey, payload, 30);
  return NextResponse.json({ ...payload, cached: false });
}
