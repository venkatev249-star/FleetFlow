"use client";
import React, { useEffect, useState, useCallback, useMemo } from "react";
import { Plus, Route as RouteIcon, Clock, Navigation, Trash2 } from "lucide-react";
import { toast } from "sonner";
import type { RouteStatus } from "@prisma/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { PageHeader } from "@/components/shared/page-header";
import { RouteStatusBadge } from "@/components/shared/status-badge";
import { LeafletMap, type MapMarker, type MapPolyline } from "@/components/maps/leaflet-map";
import { useApp } from "@/components/providers/auth-socket-provider";
import { cn } from "@/lib/utils";

interface RouteItem {
  id: string;
  code: string;
  name: string;
  originName: string;
  originLat: number;
  originLng: number;
  destinationName: string;
  destinationLat: number;
  destinationLng: number;
  distanceKm: number;
  estimatedMinutes: number;
  waypoints: { lat: number; lng: number; name?: string }[] | null;
  status: RouteStatus;
  driver: { id: string; user: { name: string } } | null;
  vehicle: { id: string; registrationNumber: string } | null;
  _count: { shipments: number };
}

export default function RoutesPage() {
  const { user } = useApp();
  const isStaff =
    user?.role === "SUPER_ADMIN" || user?.role === "ADMIN" || user?.role === "FLEET_MANAGER";

  const [routes, setRoutes] = useState<RouteItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [drivers, setDrivers] = useState<{ id: string; user: { name: string } }[]>([]);
  const [vehicles, setVehicles] = useState<{ id: string; registrationNumber: string }[]>([]);
  const [open, setOpen] = useState(false);

  const [form, setForm] = useState({
    name: "",
    originName: "Chicago, IL",
    originLat: "41.8781",
    originLng: "-87.6298",
    destinationName: "Denver, CO",
    destinationLat: "39.7392",
    destinationLng: "-104.9903",
    driverId: "",
    vehicleId: "",
    status: "PLANNED" as RouteStatus,
  });

  const load = useCallback(async () => {
    const res = await fetch("/api/routes", { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      setRoutes(data.routes || []);
      if (!selectedId && data.routes?.length > 0) setSelectedId(data.routes[0].id);
    }
  }, [selectedId]);

  useEffect(() => {
    load();
    if (isStaff) {
      fetch("/api/drivers")
        .then((r) => (r.ok ? r.json() : { drivers: [] }))
        .then((d) => setDrivers(d.drivers || []));
      fetch("/api/vehicles")
        .then((r) => (r.ok ? r.json() : { vehicles: [] }))
        .then((d) => setVehicles(d.vehicles || []));
    }
  }, [load, isStaff]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/routes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...form,
        originLat: Number(form.originLat),
        originLng: Number(form.originLng),
        destinationLat: Number(form.destinationLat),
        destinationLng: Number(form.destinationLng),
        driverId: form.driverId || null,
        vehicleId: form.vehicleId || null,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      toast.error(data.error || "Failed to create route");
      return;
    }
    toast.success(`Route ${data.route.code} created`);
    setOpen(false);
    setSelectedId(data.route.id);
    load();
  }

  async function updateStatus(id: string, status: RouteStatus) {
    const res = await fetch(`/api/routes/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      toast.success("Route status updated");
      load();
    }
  }

  async function deleteRoute(id: string) {
    const res = await fetch(`/api/routes/${id}`, { method: "DELETE" });
    if (res.ok) {
      toast.success("Route deleted");
      if (selectedId === id) setSelectedId(null);
      load();
    }
  }

  const markers: MapMarker[] = useMemo(() => {
    const list: MapMarker[] = [];
    const selected = routes.find((r) => r.id === selectedId);
    const items = selected ? [selected] : routes;
    items.forEach((r) => {
      list.push({
        id: `o-${r.id}`,
        lat: r.originLat,
        lng: r.originLng,
        title: `Origin: ${r.originName}`,
        subtitle: r.code,
        kind: "pickup",
      });
      list.push({
        id: `d-${r.id}`,
        lat: r.destinationLat,
        lng: r.destinationLng,
        title: `Destination: ${r.destinationName}`,
        subtitle: r.code,
        kind: "destination",
      });
    });
    return list;
  }, [routes, selectedId]);

  const polylines: MapPolyline[] = useMemo(() => {
    return routes.map((r) => {
      const pts: [number, number][] =
        r.waypoints && r.waypoints.length >= 2
          ? r.waypoints.map((w) => [w.lat, w.lng])
          : [
              [r.originLat, r.originLng],
              [r.destinationLat, r.destinationLng],
            ];
      return {
        id: r.id,
        positions: pts,
        color: r.id === selectedId ? "#20B486" : "#1769AA",
        dashed: r.id !== selectedId,
      };
    });
  }, [routes, selectedId]);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Route Management"
        description="Plan corridors, compute Haversine distances & travel durations, and assign fleet assets."
        actions={
          isStaff && (
            <Button onClick={() => setOpen(true)} variant="accent">
              <Plus className="h-4 w-4" />
              Create Route
            </Button>
          )
        }
      />

      <div className="grid gap-5 lg:grid-cols-12">
        <Card className="overflow-hidden lg:col-span-7">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2">
              <Navigation className="h-4 w-4 text-[#20B486]" />
              OpenStreetMap Route Visualization
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <LeafletMap markers={markers} polylines={polylines} className="h-[480px] w-full" />
          </CardContent>
        </Card>

        <div className="space-y-3 lg:col-span-5">
          {routes.map((r) => (
            <Card
              key={r.id}
              onClick={() => setSelectedId(r.id)}
              className={cn(
                "cursor-pointer p-4 transition",
                r.id === selectedId
                  ? "border-[#20B486] ring-1 ring-[#20B486]/30"
                  : "hover:border-slate-300"
              )}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="font-mono text-xs font-bold text-[#1769AA]">{r.code}</span>
                  <h3 className="text-sm font-bold text-[#123B63]">{r.name}</h3>
                </div>
                <RouteStatusBadge status={r.status} />
              </div>
              <p className="mt-2 text-xs text-slate-700">
                {r.originName} &rarr; {r.destinationName}
              </p>
              <div className="mt-2 flex flex-wrap gap-3 text-xs text-slate-500">
                <span className="inline-flex items-center gap-1">
                  <RouteIcon className="h-3.5 w-3.5" />
                  {Math.round(r.distanceKm)} km
                </span>
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5" />
                  {Math.floor(r.estimatedMinutes / 60)}h {r.estimatedMinutes % 60}m
                </span>
                <span>{r.driver?.user.name || "No driver"}</span>
                <span>{r.vehicle?.registrationNumber || ""}</span>
              </div>
              {isStaff && (
                <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5" onClick={(e) => e.stopPropagation()}>
                  <NativeSelect
                    className="h-8 w-36 text-xs"
                    value={r.status}
                    onChange={(e) => updateStatus(r.id, e.target.value as RouteStatus)}
                  >
                    <option value="PLANNED">Planned</option>
                    <option value="ACTIVE">Active</option>
                    <option value="DELAYED">Delayed</option>
                    <option value="COMPLETED">Completed</option>
                    <option value="CANCELLED">Cancelled</option>
                  </NativeSelect>
                  <Button variant="ghost" size="icon" onClick={() => deleteRoute(r.id)}>
                    <Trash2 className="h-4 w-4 text-rose-500" />
                  </Button>
                </div>
              )}
            </Card>
          ))}
        </div>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Create Logistics Route</DialogTitle>
            <DialogDescription>
              Distance and estimated travel duration are auto-calculated from coordinates.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-3">
            <div className="space-y-1">
              <Label>Route Name</Label>
              <Input
                required
                placeholder="e.g., Heartland Express Corridor"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div className="col-span-1 space-y-1">
                <Label>Origin</Label>
                <Input required value={form.originName} onChange={(e) => setForm({ ...form, originName: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label>Origin Lat</Label>
                <Input type="number" step="any" required value={form.originLat} onChange={(e) => setForm({ ...form, originLat: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label>Origin Lng</Label>
                <Input type="number" step="any" required value={form.originLng} onChange={(e) => setForm({ ...form, originLng: e.target.value })} />
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div className="col-span-1 space-y-1">
                <Label>Destination</Label>
                <Input required value={form.destinationName} onChange={(e) => setForm({ ...form, destinationName: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label>Dest Lat</Label>
                <Input type="number" step="any" required value={form.destinationLat} onChange={(e) => setForm({ ...form, destinationLat: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label>Dest Lng</Label>
                <Input type="number" step="any" required value={form.destinationLng} onChange={(e) => setForm({ ...form, destinationLng: e.target.value })} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Driver</Label>
                <NativeSelect value={form.driverId} onChange={(e) => setForm({ ...form, driverId: e.target.value })}>
                  <option value="">Unassigned</option>
                  {drivers.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.user.name}
                    </option>
                  ))}
                </NativeSelect>
              </div>
              <div className="space-y-1">
                <Label>Vehicle</Label>
                <NativeSelect value={form.vehicleId} onChange={(e) => setForm({ ...form, vehicleId: e.target.value })}>
                  <option value="">Unassigned</option>
                  {vehicles.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.registrationNumber}
                    </option>
                  ))}
                </NativeSelect>
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="accent">
                Create Route
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
