"use client";
import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import {
  Package,
  Truck,
  Users,
  DollarSign,
  CheckCircle2,
  Clock,
  RefreshCw,
  ArrowRight,
  Activity,
  Warehouse,
} from "lucide-react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/native-select";
import { Skeleton } from "@/components/ui/skeleton";
import { Progress } from "@/components/ui/progress";
import { KpiCard } from "@/components/shared/kpi-card";
import { PageHeader } from "@/components/shared/page-header";
import { ShipmentStatusBadge } from "@/components/shared/status-badge";
import { formatCurrency, formatDateTime, formatNumber } from "@/lib/utils";
import { SHIPMENT_STATUS_LABELS } from "@/lib/constants";
import type { ShipmentStatus } from "@prisma/client";
import { useApp } from "@/components/providers/auth-socket-provider";

const PIE_COLORS = ["#123B63", "#1769AA", "#20B486", "#F59E0B", "#6366F1", "#E11D48", "#64748B"];

interface DashboardData {
  kpis: {
    totalShipments: number;
    activeDeliveries: number;
    availableDrivers: number;
    totalDrivers: number;
    totalVehicles: number;
    vehiclesInUse: number;
    maintenanceVehicles: number;
    pendingOrders: number;
    completedDeliveries: number;
    cancelledShipments: number;
    totalRevenue: number;
    onTimeRate: number;
  };
  monthlySeries: {
    month: string;
    shipments: number;
    delivered: number;
    revenue: number;
    pending: number;
  }[];
  statusBreakdown: { status: ShipmentStatus; count: number }[];
  recentActivities: {
    id: string;
    action: string;
    entity: string;
    createdAt: string;
    user: { name: string; role: string } | null;
  }[];
  recentShipments: {
    id: string;
    trackingCode: string;
    pickupCity: string;
    deliveryCity: string;
    status: ShipmentStatus;
    priceUsd: number;
    createdAt: string;
    customer: { name: string; company: string | null };
    driver: { user: { name: string } } | null;
  }[];
  warehouses: {
    id: string;
    name: string;
    code: string;
    capacityUnits: number;
    occupiedUnits: number;
    status: string;
  }[];
  cached?: boolean;
}

export default function DashboardPage() {
  const { socket } = useApp();
  const [days, setDays] = useState("180");
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);

  const loadStats = useCallback(async (selectedDays: string) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/dashboard/stats?days=${selectedDays}`, { cache: "no-store" });
      if (!res.ok) throw new Error("Failed to load dashboard");
      const json = await res.json();
      setData(json);
    } catch {
      toast.error("Could not load dashboard metrics");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStats(days);
  }, [days, loadStats]);

  // Real-time refresh when shipments change
  useEffect(() => {
    if (!socket) return;
    const handler = () => loadStats(days);
    socket.on("shipment:created", handler);
    socket.on("shipment:updated", handler);
    return () => {
      socket.off("shipment:created", handler);
      socket.off("shipment:updated", handler);
    };
  }, [socket, days, loadStats]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Operations Dashboard"
        description="Live overview of shipments, fleet capacity, revenue, and operational activity."
        actions={
          <>
            <NativeSelect
              value={days}
              onChange={(e) => setDays(e.target.value)}
              className="w-40 h-9"
              aria-label="Date range filter"
            >
              <option value="30">Last 30 days</option>
              <option value="90">Last 90 days</option>
              <option value="180">Last 6 months</option>
              <option value="365">Last 12 months</option>
            </NativeSelect>
            <Button variant="outline" size="sm" onClick={() => loadStats(days)} disabled={loading}>
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </Button>
            <Button asChild size="sm" variant="accent">
              <Link href="/shipments">
                Manage Shipments
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
          </>
        }
      />

      {loading && !data ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="h-28 rounded-xl" />
          ))}
        </div>
      ) : data ? (
        <>
          {/* KPI Grid */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <KpiCard
              title="Total Shipments"
              value={formatNumber(data.kpis.totalShipments)}
              subtitle={`${data.kpis.onTimeRate}% on-time delivery`}
              icon={Package}
              tone="primary"
            />
            <KpiCard
              title="Active Deliveries"
              value={formatNumber(data.kpis.activeDeliveries)}
              subtitle="In progress across corridors"
              icon={Truck}
              tone="secondary"
            />
            <KpiCard
              title="Available Drivers"
              value={`${data.kpis.availableDrivers} / ${data.kpis.totalDrivers}`}
              subtitle="Ready for dispatch"
              icon={Users}
              tone="accent"
            />
            <KpiCard
              title="Revenue Overview"
              value={formatCurrency(data.kpis.totalRevenue)}
              subtitle={`Last ${days} days`}
              icon={DollarSign}
              tone="accent"
            />
            <KpiCard
              title="Pending Orders"
              value={formatNumber(data.kpis.pendingOrders)}
              subtitle="Awaiting driver assignment"
              icon={Clock}
              tone="amber"
            />
            <KpiCard
              title="Completed Deliveries"
              value={formatNumber(data.kpis.completedDeliveries)}
              subtitle={`${data.kpis.cancelledShipments} cancelled`}
              icon={CheckCircle2}
              tone="accent"
            />
            <KpiCard
              title="Total Vehicles"
              value={formatNumber(data.kpis.totalVehicles)}
              subtitle={`${data.kpis.vehiclesInUse} in use · ${data.kpis.maintenanceVehicles} in service`}
              icon={Truck}
              tone="primary"
            />
            <KpiCard
              title="Warehouses"
              value={formatNumber(data.warehouses.length)}
              subtitle="Active fulfillment hubs"
              icon={Warehouse}
              tone="slate"
            />
          </div>

          {/* Charts Row */}
          <div className="grid gap-5 lg:grid-cols-12">
            <Card className="lg:col-span-8">
              <CardHeader>
                <CardTitle>Revenue &amp; Shipment Trend</CardTitle>
                <CardDescription>Monthly freight revenue (USD) computed from PostgreSQL</CardDescription>
              </CardHeader>
              <CardContent className="h-[300px]">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={data.monthlySeries}>
                    <defs>
                      <linearGradient id="revGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#1769AA" stopOpacity={0.28} />
                        <stop offset="95%" stopColor="#1769AA" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="month" tick={{ fontSize: 12, fill: "#64748B" }} />
                    <YAxis tick={{ fontSize: 12, fill: "#64748B" }} />
                    <Tooltip
                      formatter={(val: number, name: string) =>
                        name === "revenue" ? [formatCurrency(val), "Revenue"] : [val, "Shipments"]
                      }
                    />
                    <Area
                      type="monotone"
                      dataKey="revenue"
                      stroke="#1769AA"
                      strokeWidth={2.5}
                      fill="url(#revGrad)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card className="lg:col-span-4">
              <CardHeader>
                <CardTitle>Status Breakdown</CardTitle>
                <CardDescription>Shipments by lifecycle stage</CardDescription>
              </CardHeader>
              <CardContent className="h-[300px] flex flex-col">
                <div className="flex-1 min-h-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={data.statusBreakdown}
                        dataKey="count"
                        nameKey="status"
                        cx="50%"
                        cy="50%"
                        innerRadius={52}
                        outerRadius={82}
                        paddingAngle={3}
                      >
                        {data.statusBreakdown.map((entry, idx) => (
                          <Cell key={entry.status} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip
                        formatter={(val: number, name: string) => [
                          val,
                          SHIPMENT_STATUS_LABELS[name as ShipmentStatus] || name,
                        ]}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="mt-2 grid grid-cols-2 gap-1.5 text-xs">
                  {data.statusBreakdown.slice(0, 6).map((item, idx) => (
                    <div key={item.status} className="flex items-center gap-1.5 truncate">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: PIE_COLORS[idx % PIE_COLORS.length] }}
                      />
                      <span className="truncate text-slate-600">
                        {SHIPMENT_STATUS_LABELS[item.status]} ({item.count})
                      </span>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Delivery Performance + Warehouse Capacity */}
          <div className="grid gap-5 lg:grid-cols-12">
            <Card className="lg:col-span-7">
              <CardHeader>
                <CardTitle>Delivery Performance</CardTitle>
                <CardDescription>Total vs delivered vs pending shipments by month</CardDescription>
              </CardHeader>
              <CardContent className="h-[260px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.monthlySeries}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="month" tick={{ fontSize: 12, fill: "#64748B" }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: "#64748B" }} />
                    <Tooltip />
                    <Bar dataKey="shipments" name="Total" fill="#123B63" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="delivered" name="Delivered" fill="#20B486" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="pending" name="Pending" fill="#F59E0B" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card className="lg:col-span-5">
              <CardHeader className="flex flex-row items-center justify-between">
                <div>
                  <CardTitle>Warehouse Utilization</CardTitle>
                  <CardDescription>Current storage occupancy across hubs</CardDescription>
                </div>
                <Button asChild variant="ghost" size="sm">
                  <Link href="/warehouses">View all</Link>
                </Button>
              </CardHeader>
              <CardContent className="space-y-4">
                {data.warehouses.map((w) => {
                  const pct =
                    w.capacityUnits > 0
                      ? Math.min(100, Math.round((w.occupiedUnits / w.capacityUnits) * 100))
                      : 0;
                  return (
                    <div key={w.id} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-[#172B4D]">
                          {w.name} <span className="font-normal text-slate-400">({w.code})</span>
                        </span>
                        <span className="font-semibold text-[#123B63]">{pct}%</span>
                      </div>
                      <Progress
                        value={pct}
                        indicatorClassName={
                          pct >= 90 ? "bg-rose-500" : pct >= 75 ? "bg-amber-500" : "bg-[#20B486]"
                        }
                      />
                    </div>
                  );
                })}
              </CardContent>
            </Card>
          </div>

          {/* Bottom Row: Recent Shipments & Activity */}
          <div className="grid gap-5 lg:grid-cols-12">
            <Card className="lg:col-span-8">
              <CardHeader className="flex flex-row items-center justify-between">
                <div>
                  <CardTitle>Recent Shipments</CardTitle>
                  <CardDescription>Latest freight orders logged in the system</CardDescription>
                </div>
                <Button asChild variant="outline" size="sm">
                  <Link href="/shipments">All Shipments</Link>
                </Button>
              </CardHeader>
              <CardContent className="p-0 overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="border-y border-slate-100 bg-slate-50/70 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-5 py-3 text-left font-semibold">Tracking ID</th>
                      <th className="px-4 py-3 text-left font-semibold">Route</th>
                      <th className="px-4 py-3 text-left font-semibold">Customer</th>
                      <th className="px-4 py-3 text-left font-semibold">Status</th>
                      <th className="px-5 py-3 text-right font-semibold">Value</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.recentShipments.map((sh) => (
                      <tr key={sh.id} className="hover:bg-[#F5F7FB]">
                        <td className="px-5 py-3 font-mono text-xs font-semibold text-[#1769AA]">
                          <Link href={`/shipments/${sh.id}`} className="hover:underline">
                            {sh.trackingCode}
                          </Link>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-700 whitespace-nowrap">
                          {sh.pickupCity} &rarr; {sh.deliveryCity}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600">{sh.customer.name}</td>
                        <td className="px-4 py-3">
                          <ShipmentStatusBadge status={sh.status} />
                        </td>
                        <td className="px-5 py-3 text-right text-xs font-semibold text-[#172B4D]">
                          {formatCurrency(sh.priceUsd)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>

            <Card className="lg:col-span-4">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Activity className="h-4 w-4 text-[#20B486]" />
                  Recent Activity
                </CardTitle>
                <CardDescription>Audit events across FleetFlow</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {data.recentActivities.length === 0 ? (
                  <p className="text-xs text-slate-500">No recent activity logged.</p>
                ) : (
                  data.recentActivities.map((act) => (
                    <div
                      key={act.id}
                      className="flex items-start justify-between gap-2 border-b border-slate-100 pb-2.5 last:border-0 last:pb-0"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#172B4D] truncate">
                          {act.action.replace(/_/g, " ")}
                        </p>
                        <p className="text-[11px] text-slate-500 truncate">
                          {act.user?.name || "System"} · {act.entity}
                        </p>
                      </div>
                      <span className="shrink-0 text-[10px] text-slate-400">
                        {formatDateTime(act.createdAt)}
                      </span>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>
        </>
      ) : null}
    </div>
  );
}
