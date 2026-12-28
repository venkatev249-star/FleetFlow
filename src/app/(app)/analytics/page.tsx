"use client";
import React, { useEffect, useState, useCallback } from "react";
import { Download, TrendingUp, CheckCircle2, DollarSign, Truck } from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/native-select";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/shared/page-header";
import { KpiCard } from "@/components/shared/kpi-card";
import { formatCurrency } from "@/lib/utils";

const COLORS = ["#20B486", "#1769AA", "#F59E0B", "#123B63"];

interface AnalyticsData {
  summary: {
    totalShipments: number;
    deliveredCount: number;
    pendingCount: number;
    activeCount: number;
    deliverySuccessRate: number;
    onTimeRate: number;
    totalRevenue: number;
    avgOrderValue: number;
  };
  monthlySeries: {
    month: string;
    total: number;
    delivered: number;
    pending: number;
    cancelled: number;
    revenue: number;
  }[];
  driverPerformance: {
    id: string;
    name: string;
    rating: number;
    totalDeliveries: number;
    onTimeRate: number;
    availability: string;
  }[];
  vehicleUtilization: { status: string; count: number }[];
  warehousePerformance: {
    code: string;
    name: string;
    utilizationPct: number;
    incoming: number;
    outgoing: number;
  }[];
  pendingVsCompleted: { name: string; value: number }[];
}

export default function AnalyticsPage() {
  const [months, setMonths] = useState("6");
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/analytics?months=${months}`, { cache: "no-store" });
      if (!res.ok) throw new Error();
      setData(await res.json());
    } catch {
      toast.error("Failed to load analytics");
    } finally {
      setLoading(false);
    }
  }, [months]);

  useEffect(() => {
    load();
  }, [load]);

  function exportCsv(type: "shipments" | "drivers") {
    window.location.href = `/api/analytics/export?type=${type}`;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Analytics & Reports"
        description="Executive KPIs computed live from PostgreSQL with downloadable CSV reports."
        actions={
          <>
            <NativeSelect value={months} onChange={(e) => setMonths(e.target.value)} className="w-36 h-9">
              <option value="3">Last 3 months</option>
              <option value="6">Last 6 months</option>
              <option value="12">Last 12 months</option>
            </NativeSelect>
            <Button variant="outline" size="sm" onClick={() => exportCsv("drivers")}>
              <Download className="h-4 w-4" />
              Drivers CSV
            </Button>
            <Button variant="accent" size="sm" onClick={() => exportCsv("shipments")}>
              <Download className="h-4 w-4" />
              Shipments CSV
            </Button>
          </>
        }
      />

      {loading || !data ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-28 rounded-xl" />
          ))}
        </div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <KpiCard
              title="Delivery Success Rate"
              value={`${data.summary.deliverySuccessRate}%`}
              subtitle={`${data.summary.deliveredCount} of ${data.summary.totalShipments} orders`}
              icon={CheckCircle2}
              tone="accent"
            />
            <KpiCard
              title="On-Time Delivery"
              value={`${data.summary.onTimeRate}%`}
              subtitle="Completed vs SLA estimate"
              icon={TrendingUp}
              tone="secondary"
            />
            <KpiCard
              title="Total Revenue"
              value={formatCurrency(data.summary.totalRevenue)}
              subtitle={`Avg order ${formatCurrency(data.summary.avgOrderValue)}`}
              icon={DollarSign}
              tone="primary"
            />
            <KpiCard
              title="Active / Pending"
              value={`${data.summary.activeCount} / ${data.summary.pendingCount}`}
              subtitle="In-flight freight pipeline"
              icon={Truck}
              tone="amber"
            />
          </div>

          <div className="grid gap-5 lg:grid-cols-12">
            <Card className="lg:col-span-8">
              <CardHeader>
                <CardTitle>Monthly Shipments &amp; Revenue</CardTitle>
                <CardDescription>Volume trend alongside generated revenue</CardDescription>
              </CardHeader>
              <CardContent className="h-[300px]">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={data.monthlySeries}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                    <YAxis yAxisId="left" tick={{ fontSize: 12 }} />
                    <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Legend />
                    <Line yAxisId="left" type="monotone" dataKey="revenue" name="Revenue ($)" stroke="#1769AA" strokeWidth={2.5} />
                    <Line yAxisId="right" type="monotone" dataKey="total" name="Shipments" stroke="#20B486" strokeWidth={2.5} />
                  </LineChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card className="lg:col-span-4">
              <CardHeader>
                <CardTitle>Pending vs Completed</CardTitle>
                <CardDescription>Current fulfillment distribution</CardDescription>
              </CardHeader>
              <CardContent className="h-[300px]">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={data.pendingVsCompleted} dataKey="value" nameKey="name" innerRadius={55} outerRadius={85} paddingAngle={4}>
                      {data.pendingVsCompleted.map((entry, idx) => (
                        <Cell key={entry.name} fill={COLORS[idx % COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-5 lg:grid-cols-12">
            <Card className="lg:col-span-6">
              <CardHeader>
                <CardTitle>Driver Performance</CardTitle>
                <CardDescription>Total completed deliveries per driver</CardDescription>
              </CardHeader>
              <CardContent className="h-[280px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.driverPerformance} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis type="number" tick={{ fontSize: 12 }} />
                    <YAxis dataKey="name" type="category" width={110} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="totalDeliveries" name="Deliveries" fill="#123B63" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card className="lg:col-span-6">
              <CardHeader>
                <CardTitle>Warehouse Performance</CardTitle>
                <CardDescription>Storage utilization % and shipment flow</CardDescription>
              </CardHeader>
              <CardContent className="h-[280px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.warehousePerformance}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="code" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="utilizationPct" name="Utilization %" fill="#1769AA" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="outgoing" name="Outgoing" fill="#20B486" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
