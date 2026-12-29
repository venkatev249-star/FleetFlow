"use client";
import React, { useEffect, useState, useCallback, useMemo } from "react";
import Link from "next/link";
import { Play, Square, RefreshCw, AlertTriangle, Navigation, Radio } from "lucide-react";
import { toast } from "sonner";
import type { ShipmentStatus } from "@prisma/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/shared/page-header";
import { ShipmentStatusBadge } from "@/components/shared/status-badge";
import {
  TrackingHistoryTimeline,
  type TrackingTimelineEvent,
} from "@/components/shared/tracking-timeline";
import { LeafletMap, type MapMarker, type MapPolyline } from "@/components/maps/leaflet-map";
import { useApp } from "@/components/providers/auth-socket-provider";
import { formatDate, formatDateTime, cn } from "@/lib/utils";

interface LiveShipment {
  id: string;
  trackingCode: string;
  status: ShipmentStatus;
  pickupCity: string;
  pickupLat: number;
  pickupLng: number;
  deliveryCity: string;
  deliveryLat: number;
  deliveryLng: number;
  estimatedDelivery: string;
  driver: { user: { name: string; phone: string | null } } | null;
  vehicle: {
    registrationNumber: string;
    vehicleType: string;
    make: string;
    model: string;
    fuelLevelPct: number;
  } | null;
  trackingEvents: TrackingTimelineEvent[];
  _count?: { trackingEvents: number };
}

function mergeTrackingEvent(
  existing: TrackingTimelineEvent[],
  incoming: TrackingTimelineEvent,
  maxItems?: number
): TrackingTimelineEvent[] {
  const isDuplicate = existing.some(
    (x) =>
      x.id === incoming.id ||
      (x.status === incoming.status &&
        x.locationName === incoming.locationName &&
        x.recordedAt === incoming.recordedAt)
  );
  if (isDuplicate) return existing;
  const merged = [incoming, ...existing];
  return typeof maxItems === "number" ? merged.slice(0, maxItems) : merged;
}

export default function LiveTrackingPage() {
  const { user, socket, socketConnected } = useApp();
  const isStaff =
    user?.role === "SUPER_ADMIN" || user?.role === "ADMIN" || user?.role === "FLEET_MANAGER";

  const [shipments, setShipments] = useState<LiveShipment[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedHistory, setSelectedHistory] = useState<TrackingTimelineEvent[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [simRunning, setSimRunning] = useState(false);
  const [loading, setLoading] = useState(true);
  const [ticking, setTicking] = useState(false);

  const loadLive = useCallback(async () => {
    try {
      const res = await fetch("/api/tracking/live", { cache: "no-store" });
      if (!res.ok) throw new Error();
      const data = await res.json();
      const rows: LiveShipment[] = data.shipments || [];
      setShipments(rows);
      setSimRunning(Boolean(data.realtime?.simulationRunning));
      setSelectedId((current) => {
        if (current && rows.some((r) => r.id === current)) return current;
        return rows.length > 0 ? rows[0].id : null;
      });
    } catch {
      toast.error("Unable to load live tracking data");
    } finally {
      setLoading(false);
    }
  }, []);

  const loadSelectedHistory = useCallback(async (shipmentId: string) => {
    setHistoryLoading(true);
    try {
      const res = await fetch(`/api/shipments/${shipmentId}/tracking`, { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setSelectedHistory(data.events || []);
      }
    } catch {
      // Keep preview events if history refresh fails temporarily
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  useEffect(() => {
    loadLive();
  }, [loadLive]);

  useEffect(() => {
    if (!selectedId) {
      setSelectedHistory([]);
      return;
    }
    loadSelectedHistory(selectedId);
  }, [selectedId, loadSelectedHistory]);

  // Subscribe to the selected shipment room for targeted tracking events
  useEffect(() => {
    if (!socket || !selectedId) return;
    socket.emit("shipment:subscribe", selectedId);
    return () => {
      socket.emit("shipment:unsubscribe", selectedId);
    };
  }, [socket, selectedId]);

  // Listen to live Socket.IO location & status broadcasts
  useEffect(() => {
    if (!socket) return;

    const onLocation = (payload: {
      shipmentId: string;
      latitude?: number;
      longitude?: number;
      locationName?: string;
      speedKmh?: number;
      isSimulated?: boolean;
      recordedAt?: string;
      status: ShipmentStatus;
      trackingEvent?: TrackingTimelineEvent;
    }) => {
      if (payload.trackingEvent) {
        const ev = payload.trackingEvent;
        setShipments((prev) =>
          prev.map((s) =>
            s.id === payload.shipmentId
              ? {
                  ...s,
                  status: payload.status,
                  trackingEvents: mergeTrackingEvent(s.trackingEvents, ev, 25),
                }
              : s
          )
        );
        if (payload.shipmentId === selectedId) {
          setSelectedHistory((prev) => mergeTrackingEvent(prev, ev));
        }
        return;
      }
      if (payload.latitude === undefined || payload.longitude === undefined) {
        loadLive();
        if (payload.shipmentId === selectedId) {
          loadSelectedHistory(selectedId);
        }
        return;
      }
      const fallbackEvent: TrackingTimelineEvent = {
        id: `live-${payload.shipmentId}-${payload.recordedAt || Date.now()}`,
        status: payload.status,
        latitude: payload.latitude,
        longitude: payload.longitude,
        locationName: payload.locationName || "Location update",
        speedKmh: payload.speedKmh,
        isSimulated: payload.isSimulated,
        recordedAt: payload.recordedAt || new Date().toISOString(),
      };
      setShipments((prev) =>
        prev.map((s) =>
          s.id === payload.shipmentId
            ? {
                ...s,
                status: payload.status,
                trackingEvents: mergeTrackingEvent(s.trackingEvents, fallbackEvent, 25),
              }
            : s
        )
      );
      if (payload.shipmentId === selectedId) {
        setSelectedHistory((prev) => mergeTrackingEvent(prev, fallbackEvent));
      }
    };

    const onSimStatus = (s: { running: boolean }) => setSimRunning(s.running);
    const onShipmentChange = (payload?: { shipmentId?: string }) => {
      loadLive();
      if (selectedId && (!payload?.shipmentId || payload.shipmentId === selectedId)) {
        loadSelectedHistory(selectedId);
      }
    };

    socket.on("fleet:location", onLocation);
    socket.on("shipment:tracking", onLocation);
    socket.on("simulation:status", onSimStatus);
    socket.on("shipment:updated", onShipmentChange);
    socket.on("shipment:created", onShipmentChange);
    return () => {
      socket.off("fleet:location", onLocation);
      socket.off("shipment:tracking", onLocation);
      socket.off("simulation:status", onSimStatus);
      socket.off("shipment:updated", onShipmentChange);
      socket.off("shipment:created", onShipmentChange);
    };
  }, [socket, selectedId, loadLive, loadSelectedHistory]);

  async function controlSimulation(action: "start" | "stop" | "tick") {
    setTicking(true);
    try {
      const res = await fetch("/api/tracking/simulate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Simulation action failed");
        return;
      }
      if (action === "start") {
        setSimRunning(true);
        toast.success("Simulated GPS stream started");
      } else if (action === "stop") {
        setSimRunning(false);
        toast.info("Simulated GPS stream paused");
      } else {
        toast.success(`Updated ${data.updatedCount} active vehicle positions (Simulated GPS)`);
        loadLive();
      }
    } finally {
      setTicking(false);
    }
  }

  const hasSimulated = useMemo(
    () => shipments.some((s) => s.trackingEvents[0]?.isSimulated),
    [shipments]
  );

  const markers: MapMarker[] = useMemo(() => {
    const list: MapMarker[] = [];
    const targetList = selectedId ? shipments.filter((s) => s.id === selectedId) : shipments;

    targetList.forEach((s) => {
      list.push({
        id: `p-${s.id}`,
        lat: s.pickupLat,
        lng: s.pickupLng,
        title: `Pickup: ${s.pickupCity}`,
        subtitle: s.trackingCode,
        kind: "pickup",
      });
      list.push({
        id: `d-${s.id}`,
        lat: s.deliveryLat,
        lng: s.deliveryLng,
        title: `Destination: ${s.deliveryCity}`,
        subtitle: s.trackingCode,
        kind: "destination",
      });
    });

    shipments.forEach((s) => {
      const ev = s.trackingEvents[0];
      list.push({
        id: `v-${s.id}`,
        lat: ev ? ev.latitude : s.pickupLat,
        lng: ev ? ev.longitude : s.pickupLng,
        title: `${s.trackingCode}${s.vehicle ? ` · ${s.vehicle.registrationNumber}` : ""}`,
        subtitle: `${ev?.locationName || s.pickupCity}${ev?.speedKmh ? ` (${ev.speedKmh} km/h)` : ""}`,
        kind: "vehicle",
        isSimulated: Boolean(ev?.isSimulated),
        onClick: () => setSelectedId(s.id),
      });
    });

    return list;
  }, [shipments, selectedId]);

  const polylines: MapPolyline[] = useMemo(() => {
    return shipments.map((s) => {
      const ev = s.trackingEvents[0];
      const selected = s.id === selectedId;
      return {
        id: `line-${s.id}`,
        positions: [
          [s.pickupLat, s.pickupLng],
          ...(ev ? ([[ev.latitude, ev.longitude]] as [number, number][]) : []),
          [s.deliveryLat, s.deliveryLng],
        ],
        color: selected ? "#20B486" : "#1769AA",
        dashed: !selected,
      };
    });
  }, [shipments, selectedId]);

  const selected = shipments.find((s) => s.id === selectedId) || null;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Real-Time Fleet Tracking"
        description="Interactive OpenStreetMap telemetry powered by WebSockets / Socket.IO."
        actions={
          <>
            {isStaff && (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => controlSimulation("tick")}
                  disabled={ticking}
                >
                  <RefreshCw className={cn("h-4 w-4", ticking && "animate-spin")} />
                  Simulate GPS Step
                </Button>
                <Button
                  size="sm"
                  variant={simRunning ? "destructive" : "accent"}
                  onClick={() => controlSimulation(simRunning ? "stop" : "start")}
                  disabled={ticking}
                >
                  {simRunning ? (
                    <>
                      <Square className="h-3.5 w-3.5" />
                      Stop Simulation
                    </>
                  ) : (
                    <>
                      <Play className="h-3.5 w-3.5" />
                      Start Live Sim
                    </>
                  )}
                </Button>
              </>
            )}
          </>
        }
      />

      {/* Explicit Simulated Data Transparency Banner */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/90 px-4 py-2.5 text-xs text-amber-900">
        <div className="flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
          <span>
            <strong>Telemetry Source Notice:</strong> No physical GPS hardware is attached in this
            environment. Vehicle movement marked <strong>Simulated GPS</strong> is generated for
            real-time demonstration and testing.
          </span>
        </div>
        <span className="inline-flex items-center gap-1.5 font-semibold">
          <Radio className={cn("h-3.5 w-3.5", socketConnected ? "text-[#20B486]" : "text-slate-400")} />
          {socketConnected ? "Socket.IO Connected" : "Polling Fallback"}
        </span>
      </div>

      <div className="grid gap-5 lg:grid-cols-12">
        {/* Map */}
        <Card className="overflow-hidden lg:col-span-8">
          <CardContent className="p-0 relative">
            <LeafletMap markers={markers} polylines={polylines} className="h-[540px] w-full" />
            {selected && (
              <div className="border-t border-slate-100 bg-white px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-sm font-bold text-[#123B63]">
                      {selected.trackingCode}
                    </span>
                    <ShipmentStatusBadge status={selected.status} />
                    {selected.trackingEvents[0]?.isSimulated && (
                      <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                        Simulated GPS
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-slate-600">
                    {selected.trackingEvents[0]?.locationName || selected.pickupCity} · ETA{" "}
                    {formatDate(selected.estimatedDelivery)}
                  </p>
                </div>
                <Button asChild size="sm" variant="secondary">
                  <Link href={`/shipments/${selected.id}`}>Open Shipment Details</Link>
                </Button>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Active Shipments List */}
        <Card className="lg:col-span-4 flex flex-col max-h-[620px]">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center justify-between">
              <span className="flex items-center gap-2">
                <Navigation className="h-4 w-4 text-[#20B486]" />
                Active Fleet ({shipments.length})
              </span>
              {hasSimulated && (
                <span className="text-[10px] font-semibold uppercase tracking-wide text-amber-700">
                  Sim Active
                </span>
              )}
            </CardTitle>
          </CardHeader>
          <CardContent className="flex-1 overflow-y-auto space-y-2.5 pt-0">
            {loading ? (
              <p className="py-8 text-center text-sm text-slate-500">Loading telemetry...</p>
            ) : shipments.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-500">
                No active shipments currently in transit.
              </p>
            ) : (
              shipments.map((s) => {
                const ev = s.trackingEvents[0];
                const isSel = s.id === selectedId;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setSelectedId(s.id)}
                    className={cn(
                      "w-full rounded-xl border p-3.5 text-left transition",
                      isSel
                        ? "border-[#20B486] bg-[#20B486]/5 shadow-sm"
                        : "border-slate-200 bg-white hover:border-slate-300"
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-[#123B63]">
                        {s.trackingCode}
                      </span>
                      <ShipmentStatusBadge status={s.status} />
                    </div>
                    <p className="mt-1.5 text-xs font-medium text-[#172B4D]">
                      {s.pickupCity} &rarr; {s.deliveryCity}
                    </p>
                    <p className="mt-1 text-[11px] text-slate-500 truncate">
                      {ev ? ev.locationName : "Awaiting location update"}
                    </p>
                    <div className="mt-2 flex items-center justify-between text-[11px] text-slate-400">
                      <span>{s.vehicle?.registrationNumber || "No vehicle"}</span>
                      <span>{ev ? formatDateTime(ev.recordedAt) : "—"}</span>
                    </div>
                  </button>
                );
              })
            )}
          </CardContent>
        </Card>
      </div>

      {selected && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>
              Tracking History — <span className="font-mono">{selected.trackingCode}</span>
            </CardTitle>
            <span className="text-xs text-slate-500">
              {selectedHistory.length > 0
                ? selectedHistory.length
                : (selected._count?.trackingEvents ?? selected.trackingEvents.length)}{" "}
              event(s)
            </span>
          </CardHeader>
          <CardContent>
            {historyLoading && selectedHistory.length === 0 && selected.trackingEvents.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500">Loading tracking history...</p>
            ) : (
              <TrackingHistoryTimeline
                events={selectedHistory.length > 0 ? selectedHistory : selected.trackingEvents || []}
                compact
              />
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
