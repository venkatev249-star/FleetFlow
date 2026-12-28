"use client";
import React, { useState } from "react";
import Link from "next/link";
import {
  Truck,
  Radar,
  ShieldCheck,
  BarChart3,
  ArrowRight,
  Search,
  MapPin,
  Clock,
  CheckCircle2,
  Warehouse,
  Globe,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { ShipmentStatusBadge } from "@/components/shared/status-badge";
import { getTrackingEventName } from "@/lib/tracking";
import { formatDate, formatDateTime } from "@/lib/utils";
import type { ShipmentStatus } from "@prisma/client";

interface TrackResult {
  trackingCode: string;
  status: ShipmentStatus;
  pickupCity: string;
  deliveryCity: string;
  estimatedDelivery: string;
  packageDescription: string;
  trackingEvents: {
    id: string;
    locationName: string;
    status: ShipmentStatus;
    notes?: string | null;
    isSimulated: boolean;
    recordedAt: string;
  }[];
}

export default function LandingPage() {
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<TrackResult | null>(null);

  async function handleTrack(e: React.FormEvent) {
    e.preventDefault();
    if (!code.trim()) return;
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const res = await fetch(`/api/shipments/track/${encodeURIComponent(code.trim())}`);
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Tracking code not found");
      } else {
        setResult(data.shipment);
      }
    } catch {
      setError("Network error while looking up shipment");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#F5F7FB] text-[#172B4D]">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#123B63] text-white">
              <Truck className="h-5 w-5" />
            </div>
            <span className="text-xl font-bold tracking-tight text-[#123B63]">FleetFlow</span>
          </Link>
          <div className="flex items-center gap-2.5">
            <Button asChild variant="ghost" size="sm">
              <Link href="/login">Sign In</Link>
            </Button>
            <Button asChild variant="accent" size="sm">
              <Link href="/register">Get Started</Link>
            </Button>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="relative overflow-hidden bg-gradient-to-br from-[#123B63] via-[#123B63] to-[#1769AA] text-white">
        <div className="absolute inset-0 opacity-10 bg-[radial-gradient(#ffffff_1px,transparent_1px)] [background-size:24px_24px]" />
        <div className="relative mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:py-24">
          <div className="grid items-center gap-12 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3.5 py-1 text-xs font-medium text-blue-100">
                <span className="h-2 w-2 rounded-full bg-[#20B486]" />
                Real-Time Fleet &amp; Supply Chain OS
              </div>
              <h1 className="mt-5 text-4xl font-bold tracking-tight sm:text-5xl lg:text-[3.35rem] leading-[1.1]">
                Enterprise Logistics,{" "}
                <span className="text-[#4EE0B2]">Unified in Real Time.</span>
              </h1>
              <p className="mt-5 max-w-2xl text-base sm:text-lg text-blue-100/90 leading-relaxed">
                Orchestrate shipments, dispatch drivers, track vehicles live on interactive maps,
                manage warehouses &amp; inventory, and export executive analytics from one secure
                role-based platform.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Button asChild size="lg" variant="accent">
                  <Link href="/login">
                    Open Command Center
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </Button>
                <Button
                  asChild
                  size="lg"
                  variant="outline"
                  className="border-white/30 bg-white/10 text-white hover:bg-white/20 hover:text-white"
                >
                  <Link href="/register">Create Customer Account</Link>
                </Button>
              </div>
              <div className="mt-10 grid grid-cols-3 gap-6 max-w-md border-t border-white/15 pt-6">
                <div>
                  <p className="text-2xl font-bold">5</p>
                  <p className="text-xs text-blue-200">RBAC User Roles</p>
                </div>
                <div>
                  <p className="text-2xl font-bold">Live</p>
                  <p className="text-xs text-blue-200">Socket.IO Telemetry</p>
                </div>
                <div>
                  <p className="text-2xl font-bold">OSM</p>
                  <p className="text-xs text-blue-200">Interactive Mapping</p>
                </div>
              </div>
            </div>

            {/* Live Tracking Lookup Card */}
            <div className="lg:col-span-5">
              <Card className="border-0 shadow-2xl">
                <CardContent className="p-6">
                  <div className="flex items-center gap-2 text-[#123B63]">
                    <Radar className="h-5 w-5 text-[#20B486]" />
                    <h2 className="text-lg font-bold">Quick Shipment Tracker</h2>
                  </div>
                  <p className="mt-1 text-sm text-slate-500">
                    Enter a FleetFlow tracking ID (try{" "}
                    <button
                      type="button"
                      onClick={() => setCode("FF-2026-100001")}
                      className="font-mono text-xs font-semibold text-[#1769AA] hover:underline"
                    >
                      FF-2026-100001
                    </button>
                    ).
                  </p>
                  <form onSubmit={handleTrack} className="mt-4 flex gap-2">
                    <div className="relative flex-1">
                      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <Input
                        placeholder="FF-2026-XXXXXX"
                        value={code}
                        onChange={(e) => setCode(e.target.value)}
                        className="pl-9 font-mono text-xs sm:text-sm"
                      />
                    </div>
                    <Button type="submit" disabled={loading} variant="secondary">
                      {loading ? "Checking..." : "Track"}
                    </Button>
                  </form>

                  {error && (
                    <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                      {error}
                    </div>
                  )}

                  {result && (
                    <div className="mt-5 space-y-3 rounded-xl border border-slate-200 bg-[#F5F7FB] p-4">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-sm font-bold text-[#123B63]">
                          {result.trackingCode}
                        </span>
                        <ShipmentStatusBadge status={result.status} />
                      </div>
                      <div className="flex items-center gap-2 text-xs text-slate-600">
                        <MapPin className="h-3.5 w-3.5 text-[#1769AA]" />
                        <span>
                          {result.pickupCity} &rarr; {result.deliveryCity}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-xs text-slate-600">
                        <Clock className="h-3.5 w-3.5 text-[#20B486]" />
                        <span>ETA: {formatDate(result.estimatedDelivery)}</span>
                      </div>
                      {result.trackingEvents[0] && (
                        <div className="border-t border-slate-200 pt-2.5 text-xs">
                          <p className="font-semibold text-[#172B4D]">
                            {getTrackingEventName(result.trackingEvents[0])} —{" "}
                            {result.trackingEvents[0].locationName}
                          </p>
                          <p className="mt-0.5 text-[11px] text-slate-500">
                            {formatDateTime(result.trackingEvents[0].recordedAt)}
                          </p>
                          {result.trackingEvents[0].notes && (
                            <p className="mt-0.5 text-[11px] text-slate-600">
                              {result.trackingEvents[0].notes}
                            </p>
                          )}
                          {result.trackingEvents[0].isSimulated && (
                            <span className="mt-1 inline-block rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                              Simulated GPS Feed
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          </div>
        </div>
      </section>

      {/* Capabilities Grid */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
        <div className="text-center max-w-2xl mx-auto">
          <h2 className="text-3xl font-bold tracking-tight text-[#123B63]">
            Built for Every Role in Your Fleet
          </h2>
          <p className="mt-3 text-slate-600">
            End-to-end PostgreSQL, Prisma, Redis, Socket.IO, and OpenStreetMap infrastructure
            engineered for real operational control.
          </p>
        </div>

        <div className="mt-12 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {[
            {
              icon: Radar,
              title: "Real-Time GPS & WebSockets",
              desc: "Track shipments and vehicles live on interactive Leaflet/OpenStreetMap maps with Socket.IO updates and clearly labeled simulation fallback.",
            },
            {
              icon: Truck,
              title: "Fleet & Maintenance Control",
              desc: "Manage vehicle registrations, capacities, fuel types, driver assignments, and preventive maintenance schedules.",
            },
            {
              icon: Warehouse,
              title: "Warehouses & Inventory",
              desc: "Monitor storage capacity utilization, incoming/outgoing shipment flows, SKU stock quantities, and low-stock alerts.",
            },
            {
              icon: ShieldCheck,
              title: "Strict Role-Based Security",
              desc: "Dedicated permissions and portals for Super Admin, Admin, Fleet Manager, Driver, and Customer with HTTP-only JWT sessions.",
            },
            {
              icon: BarChart3,
              title: "Analytics & CSV Exports",
              desc: "Interactive Recharts dashboards powered directly by PostgreSQL aggregations with date filters and one-click CSV reporting.",
            },
            {
              icon: Globe,
              title: "Mobile Driver & Customer Portals",
              desc: "Drivers update delivery status and availability on the road; customers book requests, track orders, and submit feedback.",
            },
          ].map((feat) => (
            <Card key={feat.title} className="transition hover:shadow-md hover:border-[#1769AA]/30">
              <CardContent className="p-6">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#123B63]/10 text-[#123B63]">
                  <feat.icon className="h-5 w-5" />
                </div>
                <h3 className="mt-4 text-base font-bold text-[#172B4D]">{feat.title}</h3>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">{feat.desc}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 py-8 text-sm text-slate-500 sm:flex-row sm:px-6">
          <div className="flex items-center gap-2 font-semibold text-[#123B63]">
            <CheckCircle2 className="h-4 w-4 text-[#20B486]" />
            FleetFlow Logistics Platform
          </div>
          <div className="flex gap-5">
            <Link href="/login" className="hover:text-[#123B63]">
              Sign In
            </Link>
            <Link href="/register" className="hover:text-[#123B63]">
              Register
            </Link>
            <Link href="/api/health" className="hover:text-[#123B63]">
              System Health
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
