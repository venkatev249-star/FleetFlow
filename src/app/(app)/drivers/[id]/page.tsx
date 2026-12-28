"use client";
import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Star, Truck, ShieldCheck, Mail, Phone, AlertTriangle } from "lucide-react";
import type { DriverAvailability, ShipmentStatus } from "@prisma/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { DriverStatusBadge, ShipmentStatusBadge } from "@/components/shared/status-badge";
import { formatDate } from "@/lib/utils";
import { useApp } from "@/components/providers/auth-socket-provider";

interface DriverDetail {
  id: string;
  licenseNumber: string;
  licenseClass: string;
  licenseExpiry: string;
  experienceYears: number;
  availability: DriverAvailability;
  rating: number;
  totalDeliveries: number;
  onTimeDeliveries: number;
  user: { name: string; email: string; phone: string | null; role?: string; isActive?: boolean };
  assignedVehicle: { registrationNumber: string; make: string; model: string; vehicleType: string } | null;
  shipments: {
    id: string;
    trackingCode: string;
    pickupCity: string;
    deliveryCity: string;
    status: ShipmentStatus;
    estimatedDelivery: string;
  }[];
}

export default function DriverDetailPage() {
  const params = useParams<{ id: string }>();
  const { socket } = useApp();
  const [driver, setDriver] = useState<DriverDetail | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    fetch(`/api/drivers/${params.id}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setDriver(d?.driver || null))
      .finally(() => setLoading(false));
  }, [params.id]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!socket) return;
    const onSync = () => load();
    socket.on("driver:availability", onSync);
    socket.on("shipment:created", onSync);
    socket.on("shipment:updated", onSync);
    return () => {
      socket.off("driver:availability", onSync);
      socket.off("shipment:created", onSync);
      socket.off("shipment:updated", onSync);
    };
  }, [socket, load]);

  if (loading) return <Skeleton className="h-72 rounded-xl" />;
  if (!driver) {
    return (
      <div className="rounded-xl bg-white p-8 text-center">
        <p className="font-semibold">Driver not found.</p>
        <Button asChild variant="outline" className="mt-4">
          <Link href="/drivers">Back to Drivers</Link>
        </Button>
      </div>
    );
  }

  const onTimePct =
    driver.totalDeliveries > 0
      ? Math.round((driver.onTimeDeliveries / driver.totalDeliveries) * 100)
      : 100;

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Button asChild variant="outline" size="icon">
          <Link href="/drivers">
            <ArrowLeft className="h-4 w-4" />
          </Link>
        </Button>
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold text-[#123B63]">{driver.user.name}</h1>
            <DriverStatusBadge status={driver.availability} />
            {driver.user.isActive === false && (
              <span className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-xs font-medium text-rose-700">
                <AlertTriangle className="h-3 w-3" />
                Inactive Account
              </span>
            )}
          </div>
          <p className="text-sm text-slate-500">
            License {driver.licenseNumber} ({driver.licenseClass}) · {driver.experienceYears} years experience
          </p>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card className="p-5">
          <p className="text-xs font-medium uppercase text-slate-500">Total Deliveries</p>
          <p className="mt-2 text-2xl font-bold text-[#123B63]">{driver.totalDeliveries}</p>
        </Card>
        <Card className="p-5">
          <p className="text-xs font-medium uppercase text-slate-500">On-Time Rate</p>
          <p className="mt-2 text-2xl font-bold text-[#20B486]">{onTimePct}%</p>
        </Card>
        <Card className="p-5">
          <p className="text-xs font-medium uppercase text-slate-500">Driver Rating</p>
          <p className="mt-2 flex items-center gap-1.5 text-2xl font-bold text-amber-500">
            <Star className="h-5 w-5 fill-amber-400" />
            {driver.rating.toFixed(2)}
          </p>
        </Card>
      </div>

      <div className="grid gap-5 lg:grid-cols-12">
        <Card className="lg:col-span-4">
          <CardHeader>
            <CardTitle>Profile Details</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex items-center gap-2 text-slate-700">
              <Mail className="h-4 w-4 text-slate-400" />
              {driver.user.email}
            </div>
            <div className="flex items-center gap-2 text-slate-700">
              <Phone className="h-4 w-4 text-slate-400" />
              {driver.user.phone || "No phone listed"}
            </div>
            <div className="flex items-center gap-2 text-slate-700">
              <ShieldCheck className="h-4 w-4 text-[#20B486]" />
              Expires {formatDate(driver.licenseExpiry)}
            </div>
            <div className="flex items-center gap-2 text-slate-700">
              <Truck className="h-4 w-4 text-[#1769AA]" />
              {driver.assignedVehicle
                ? `${driver.assignedVehicle.registrationNumber} — ${driver.assignedVehicle.make} ${driver.assignedVehicle.model}`
                : "No vehicle assigned"}
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-8">
          <CardHeader>
            <CardTitle>Assigned &amp; Historical Shipments</CardTitle>
          </CardHeader>
          <CardContent className="p-0 overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-y bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-5 py-3 text-left">Tracking ID</th>
                  <th className="px-4 py-3 text-left">Route</th>
                  <th className="px-4 py-3 text-left">Status</th>
                  <th className="px-5 py-3 text-right">ETA</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {driver.shipments.map((s) => (
                  <tr key={s.id} className="hover:bg-[#F5F7FB]">
                    <td className="px-5 py-3 font-mono text-xs font-semibold text-[#1769AA]">
                      <Link href={`/shipments/${s.id}`} className="hover:underline">
                        {s.trackingCode}
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {s.pickupCity} &rarr; {s.deliveryCity}
                    </td>
                    <td className="px-4 py-3">
                      <ShipmentStatusBadge status={s.status} />
                    </td>
                    <td className="px-5 py-3 text-right text-xs text-slate-500">
                      {formatDate(s.estimatedDelivery)}
                    </td>
                  </tr>
                ))}
                {driver.shipments.length === 0 && (
                  <tr>
                    <td colSpan={4} className="px-5 py-8 text-center text-xs text-slate-500">
                      No shipments assigned yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
