"use client";
import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import {
  Plus,
  Search,
  Eye,
  Trash2,
  UserPlus,
  Package,
  ChevronLeft,
  ChevronRight,
  Pencil,
  History,
} from "lucide-react";
import { toast } from "sonner";
import type { ShipmentPriority, ShipmentStatus } from "@prisma/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { NativeSelect } from "@/components/ui/native-select";
import { Card } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { PriorityBadge, ShipmentStatusBadge } from "@/components/shared/status-badge";
import {
  TrackingHistoryTimeline,
  type TrackingTimelineEvent,
} from "@/components/shared/tracking-timeline";
import { Skeleton } from "@/components/ui/skeleton";
import { formatCurrency, formatDate } from "@/lib/utils";
import { useApp } from "@/components/providers/auth-socket-provider";

interface ShipmentItem {
  id: string;
  trackingCode: string;
  pickupAddress: string;
  pickupCity: string;
  pickupLat: number;
  pickupLng: number;
  deliveryAddress: string;
  deliveryCity: string;
  deliveryLat: number;
  deliveryLng: number;
  packageDescription: string;
  weightKg: number;
  priority: ShipmentPriority;
  status: ShipmentStatus;
  estimatedDelivery: string;
  priceUsd: number;
  notes?: string | null;
  customer: { id: string; name: string; email: string; company: string | null };
  driver: { id: string; user: { name: string; isActive?: boolean; role?: string } } | null;
  vehicle: { id: string; registrationNumber: string } | null;
  trackingEvents?: TrackingTimelineEvent[];
  _count?: { trackingEvents: number };
}

interface DriverOption {
  id: string;
  availability: string;
  assignedVehicleId: string | null;
  user: { name: string };
}

interface VehicleOption {
  id: string;
  registrationNumber: string;
  make: string;
  model: string;
  status: string;
}

const CITY_PRESETS = [
  { city: "Chicago", lat: 41.8781, lng: -87.6298 },
  { city: "Newark", lat: 40.7357, lng: -74.1724 },
  { city: "Dallas", lat: 32.7767, lng: -96.797 },
  { city: "Los Angeles", lat: 34.0522, lng: -118.2437 },
  { city: "Atlanta", lat: 33.749, lng: -84.388 },
  { city: "Boston", lat: 42.3601, lng: -71.0589 },
  { city: "Phoenix", lat: 33.4484, lng: -112.074 },
  { city: "Miami", lat: 25.7617, lng: -80.1918 },
  { city: "Seattle", lat: 47.6062, lng: -122.3321 },
];

const defaultForm = {
  pickupCity: "Chicago",
  pickupAddress: "1450 Freight Pkwy, Chicago, IL",
  pickupLat: "41.8781",
  pickupLng: "-87.6298",
  deliveryCity: "Newark",
  deliveryAddress: "550 Harbor Exchange, Newark, NJ",
  deliveryLat: "40.7357",
  deliveryLng: "-74.1724",
  packageDescription: "",
  weightKg: "500",
  priority: "MEDIUM" as ShipmentPriority,
  estimatedDelivery: new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10),
  priceUsd: "",
  notes: "",
  driverId: "",
  vehicleId: "",
};

export default function ShipmentsPage() {
  const { user, socket } = useApp();
  const isStaff =
    user?.role === "SUPER_ADMIN" || user?.role === "ADMIN" || user?.role === "FLEET_MANAGER";
  const canCreate = isStaff || user?.role === "CUSTOMER";

  const [shipments, setShipments] = useState<ShipmentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [priorityFilter, setPriorityFilter] = useState("ALL");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const [drivers, setDrivers] = useState<DriverOption[]>([]);
  const [vehicles, setVehicles] = useState<VehicleOption[]>([]);

  const [formOpen, setFormOpen] = useState(false);
  const [editingShipment, setEditingShipment] = useState<ShipmentItem | null>(null);
  const [form, setForm] = useState(defaultForm);
  const [saving, setSaving] = useState(false);

  const [assignTarget, setAssignTarget] = useState<ShipmentItem | null>(null);
  const [assignDriverId, setAssignDriverId] = useState("");
  const [assignVehicleId, setAssignVehicleId] = useState("");

  const [deleteTarget, setDeleteTarget] = useState<ShipmentItem | null>(null);
  const [historyTarget, setHistoryTarget] = useState<ShipmentItem | null>(null);
  const [historyEvents, setHistoryEvents] = useState<TrackingTimelineEvent[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  async function openHistory(sh: ShipmentItem) {
    setHistoryTarget(sh);
    setHistoryEvents(sh.trackingEvents || []);
    setHistoryLoading(true);
    try {
      const res = await fetch(`/api/shipments/${sh.id}/tracking`, { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setHistoryEvents(data.events || []);
      } else {
        const data = await res.json().catch(() => ({}));
        toast.error(data.error || "Unable to load tracking history");
      }
    } catch {
      toast.error("Network error while loading tracking history");
    } finally {
      setHistoryLoading(false);
    }
  }

  const loadShipments = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        page: String(page),
        limit: "12",
        ...(search ? { search } : {}),
        ...(statusFilter !== "ALL" ? { status: statusFilter } : {}),
        ...(priorityFilter !== "ALL" ? { priority: priorityFilter } : {}),
      });
      const res = await fetch(`/api/shipments?${qs.toString()}`, { cache: "no-store" });
      if (!res.ok) throw new Error();
      const data = await res.json();
      setShipments(data.shipments || []);
      setTotalPages(data.pagination?.totalPages || 1);
    } catch {
      toast.error("Failed to load shipments");
    } finally {
      setLoading(false);
    }
  }, [page, search, statusFilter, priorityFilter]);

  useEffect(() => {
    loadShipments();
  }, [loadShipments]);

  const loadDriversAndVehicles = useCallback(async () => {
    if (!isStaff) return;
    try {
      const [d, v] = await Promise.all([
        fetch("/api/drivers?activeOnly=true", { cache: "no-store" }).then((r) =>
          r.ok ? r.json() : { drivers: [] }
        ),
        fetch("/api/vehicles", { cache: "no-store" }).then((r) =>
          r.ok ? r.json() : { vehicles: [] }
        ),
      ]);
      setDrivers(d.drivers || []);
      setVehicles(v.vehicles || []);
    } catch {
      // Non-blocking dropdown refresh
    }
  }, [isStaff]);

  useEffect(() => {
    loadDriversAndVehicles();
  }, [loadDriversAndVehicles]);

  // Real-time synchronization across portals
  useEffect(() => {
    if (!socket) return;
    const onSync = () => loadShipments();
    const onDriverSync = () => loadDriversAndVehicles();
    socket.on("shipment:created", onSync);
    socket.on("shipment:updated", onSync);
    socket.on("shipment:tracking", onSync);
    socket.on("driver:availability", onDriverSync);
    return () => {
      socket.off("shipment:created", onSync);
      socket.off("shipment:updated", onSync);
      socket.off("shipment:tracking", onSync);
      socket.off("driver:availability", onDriverSync);
    };
  }, [socket, loadShipments, loadDriversAndVehicles]);

  function openCreate() {
    setEditingShipment(null);
    setForm(defaultForm);
    loadDriversAndVehicles();
    setFormOpen(true);
  }

  function openEdit(sh: ShipmentItem) {
    setEditingShipment(sh);
    loadDriversAndVehicles();
    setForm({
      pickupCity: sh.pickupCity,
      pickupAddress: sh.pickupAddress,
      pickupLat: String(sh.pickupLat),
      pickupLng: String(sh.pickupLng),
      deliveryCity: sh.deliveryCity,
      deliveryAddress: sh.deliveryAddress,
      deliveryLat: String(sh.deliveryLat),
      deliveryLng: String(sh.deliveryLng),
      packageDescription: sh.packageDescription,
      weightKg: String(sh.weightKg),
      priority: sh.priority,
      estimatedDelivery: sh.estimatedDelivery.slice(0, 10),
      priceUsd: String(sh.priceUsd),
      notes: sh.notes || "",
      driverId: sh.driver?.id || "",
      vehicleId: sh.vehicle?.id || "",
    });
    setFormOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...form,
        pickupLat: Number(form.pickupLat),
        pickupLng: Number(form.pickupLng),
        deliveryLat: Number(form.deliveryLat),
        deliveryLng: Number(form.deliveryLng),
        weightKg: Number(form.weightKg),
        priceUsd: form.priceUsd ? Number(form.priceUsd) : undefined,
        driverId: form.driverId || null,
        vehicleId: form.vehicleId || null,
      };
      const url = editingShipment ? `/api/shipments/${editingShipment.id}` : "/api/shipments";
      const method = editingShipment ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Could not save shipment");
        return;
      }
      toast.success(editingShipment ? "Shipment updated" : `Shipment ${data.shipment.trackingCode} created`);
      setFormOpen(false);
      loadShipments();
    } catch {
      toast.error("Network error");
    } finally {
      setSaving(false);
    }
  }

  async function handleAssign(e: React.FormEvent) {
    e.preventDefault();
    if (!assignTarget || !assignDriverId) return;
    try {
      const res = await fetch(`/api/shipments/${assignTarget.id}/assign`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          driverId: assignDriverId,
          vehicleId: assignVehicleId || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Assignment failed");
        return;
      }
      toast.success("Driver & vehicle assigned");
      setAssignTarget(null);
      loadShipments();
    } catch {
      toast.error("Network error");
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    try {
      const res = await fetch(`/api/shipments/${deleteTarget.id}`, { method: "DELETE" });
      if (!res.ok) {
        const data = await res.json();
        toast.error(data.error || "Delete failed");
        return;
      }
      toast.success("Shipment removed");
      setDeleteTarget(null);
      loadShipments();
    } catch {
      toast.error("Network error");
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Shipment Management"
        description={
          isStaff
            ? "Create, edit, dispatch, and track every freight order across FleetFlow."
            : user?.role === "DRIVER"
              ? "View and manage your assigned deliveries."
              : "Track and manage your shipment requests."
        }
        actions={
          canCreate && (
            <Button onClick={openCreate} variant="accent">
              <Plus className="h-4 w-4" />
              New Shipment
            </Button>
          )
        }
      />

      {/* Filters */}
      <Card className="p-4">
        <div className="grid gap-3 md:grid-cols-12">
          <div className="relative md:col-span-6">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              placeholder="Search tracking code, city, description, customer..."
              className="pl-9"
              value={search}
              onChange={(e) => {
                setPage(1);
                setSearch(e.target.value);
              }}
            />
          </div>
          <div className="md:col-span-3">
            <NativeSelect
              value={statusFilter}
              onChange={(e) => {
                setPage(1);
                setStatusFilter(e.target.value);
              }}
            >
              <option value="ALL">All Statuses</option>
              <option value="PENDING">Pending</option>
              <option value="ASSIGNED">Assigned</option>
              <option value="PICKED_UP">Picked Up</option>
              <option value="IN_TRANSIT">In Transit</option>
              <option value="OUT_FOR_DELIVERY">Out for Delivery</option>
              <option value="DELIVERED">Delivered</option>
              <option value="CANCELLED">Cancelled</option>
            </NativeSelect>
          </div>
          <div className="md:col-span-3">
            <NativeSelect
              value={priorityFilter}
              onChange={(e) => {
                setPage(1);
                setPriorityFilter(e.target.value);
              }}
            >
              <option value="ALL">All Priorities</option>
              <option value="URGENT">Urgent</option>
              <option value="HIGH">High</option>
              <option value="MEDIUM">Medium</option>
              <option value="LOW">Low</option>
            </NativeSelect>
          </div>
        </div>
      </Card>

      {/* Table */}
      {loading ? (
        <Skeleton className="h-72 rounded-xl" />
      ) : shipments.length === 0 ? (
        <EmptyState
          icon={Package}
          title="No shipments found"
          description="Try adjusting your search filters or create a new shipment order."
          action={
            canCreate && (
              <Button onClick={openCreate} variant="secondary">
                <Plus className="h-4 w-4" />
                Create Shipment
              </Button>
            )
          }
        />
      ) : (
        <Card className="overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Tracking ID</TableHead>
                <TableHead>Origin &rarr; Destination</TableHead>
                <TableHead>Customer</TableHead>
                <TableHead>Driver / Vehicle</TableHead>
                <TableHead>Priority</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>ETA</TableHead>
                <TableHead className="text-right">Price</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {shipments.map((sh) => (
                <TableRow key={sh.id}>
                  <TableCell>
                    <Link
                      href={`/shipments/${sh.id}`}
                      className="font-mono text-xs font-semibold text-[#1769AA] hover:underline"
                    >
                      {sh.trackingCode}
                    </Link>
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    <span className="font-medium">{sh.pickupCity}</span>
                    <span className="mx-1.5 text-slate-400">&rarr;</span>
                    <span className="font-medium">{sh.deliveryCity}</span>
                  </TableCell>
                  <TableCell className="text-xs text-slate-600">{sh.customer.name}</TableCell>
                  <TableCell className="text-xs">
                    {sh.driver ? (
                      <div>
                        <p className="font-medium text-[#172B4D]">
                          {sh.driver.user.name}
                          {sh.driver.user.isActive === false && (
                            <span className="ml-1.5 rounded bg-rose-50 px-1 py-0.5 text-[10px] font-semibold text-rose-700">
                              Inactive
                            </span>
                          )}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          {sh.vehicle?.registrationNumber || "No vehicle"}
                        </p>
                      </div>
                    ) : (
                      <span className="text-slate-400">Unassigned</span>
                    )}
                  </TableCell>
                  <TableCell>
                    <PriorityBadge priority={sh.priority} />
                  </TableCell>
                  <TableCell>
                    <ShipmentStatusBadge status={sh.status} />
                  </TableCell>
                  <TableCell className="text-xs text-slate-600 whitespace-nowrap">
                    {formatDate(sh.estimatedDelivery)}
                  </TableCell>
                  <TableCell className="text-right font-semibold text-xs">
                    {formatCurrency(sh.priceUsd)}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        title="Tracking history"
                        onClick={() => openHistory(sh)}
                      >
                        <History className="h-4 w-4 text-[#20B486]" />
                      </Button>
                      <Button asChild variant="ghost" size="icon" title="View details">
                        <Link href={`/shipments/${sh.id}`}>
                          <Eye className="h-4 w-4 text-slate-600" />
                        </Link>
                      </Button>
                      {isStaff && (
                        <>
                          <Button
                            variant="ghost"
                            size="icon"
                            title="Assign driver"
                            disabled={sh.status === "DELIVERED" || sh.status === "CANCELLED"}
                            onClick={() => {
                              setAssignTarget(sh);
                              setAssignDriverId(sh.driver?.user.isActive !== false ? sh.driver?.id || "" : "");
                              setAssignVehicleId(sh.vehicle?.id || "");
                              loadDriversAndVehicles();
                            }}
                          >
                            <UserPlus className="h-4 w-4 text-[#1769AA]" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            title="Edit shipment"
                            onClick={() => openEdit(sh)}
                          >
                            <Pencil className="h-4 w-4 text-slate-600" />
                          </Button>
                        </>
                      )}
                      {(isStaff || (user?.role === "CUSTOMER" && sh.status === "PENDING")) && (
                        <Button
                          variant="ghost"
                          size="icon"
                          title="Delete shipment"
                          onClick={() => setDeleteTarget(sh)}
                        >
                          <Trash2 className="h-4 w-4 text-rose-500" />
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>

          {/* Pagination */}
          <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-xs text-slate-500">
            <span>
              Page {page} of {Math.max(1, totalPages)}
            </span>
            <div className="flex gap-1.5">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                Prev
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
                <ChevronRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        </Card>
      )}

      {/* Create / Edit Shipment Dialog */}
      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{editingShipment ? "Edit Shipment" : "Create New Shipment"}</DialogTitle>
            <DialogDescription>
              Provide pickup, destination, cargo details, and delivery priority.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSave} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label>Pickup City Preset</Label>
                <NativeSelect
                  value={form.pickupCity}
                  onChange={(e) => {
                    const preset = CITY_PRESETS.find((c) => c.city === e.target.value);
                    setForm((f) => ({
                      ...f,
                      pickupCity: e.target.value,
                      ...(preset
                        ? { pickupLat: String(preset.lat), pickupLng: String(preset.lng) }
                        : {}),
                    }));
                  }}
                >
                  {CITY_PRESETS.map((c) => (
                    <option key={c.city} value={c.city}>
                      {c.city}
                    </option>
                  ))}
                </NativeSelect>
              </div>
              <div className="space-y-1">
                <Label>Delivery City Preset</Label>
                <NativeSelect
                  value={form.deliveryCity}
                  onChange={(e) => {
                    const preset = CITY_PRESETS.find((c) => c.city === e.target.value);
                    setForm((f) => ({
                      ...f,
                      deliveryCity: e.target.value,
                      ...(preset
                        ? { deliveryLat: String(preset.lat), deliveryLng: String(preset.lng) }
                        : {}),
                    }));
                  }}
                >
                  {CITY_PRESETS.map((c) => (
                    <option key={c.city} value={c.city}>
                      {c.city}
                    </option>
                  ))}
                </NativeSelect>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label>Pickup Address</Label>
                <Input
                  required
                  value={form.pickupAddress}
                  onChange={(e) => setForm({ ...form, pickupAddress: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label>Delivery Address</Label>
                <Input
                  required
                  value={form.deliveryAddress}
                  onChange={(e) => setForm({ ...form, deliveryAddress: e.target.value })}
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label>Package Description</Label>
              <Input
                required
                placeholder="e.g., 18 pallets of industrial electronics"
                value={form.packageDescription}
                onChange={(e) => setForm({ ...form, packageDescription: e.target.value })}
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-4">
              <div className="space-y-1">
                <Label>Weight (kg)</Label>
                <Input
                  type="number"
                  step="0.1"
                  required
                  value={form.weightKg}
                  onChange={(e) => setForm({ ...form, weightKg: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label>Priority</Label>
                <NativeSelect
                  value={form.priority}
                  onChange={(e) =>
                    setForm({ ...form, priority: e.target.value as ShipmentPriority })
                  }
                >
                  <option value="LOW">Low</option>
                  <option value="MEDIUM">Medium</option>
                  <option value="HIGH">High</option>
                  <option value="URGENT">Urgent</option>
                </NativeSelect>
              </div>
              <div className="space-y-1">
                <Label>Est. Delivery</Label>
                <Input
                  type="date"
                  required
                  value={form.estimatedDelivery}
                  onChange={(e) => setForm({ ...form, estimatedDelivery: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label>Price (USD)</Label>
                <Input
                  type="number"
                  placeholder="Auto"
                  value={form.priceUsd}
                  onChange={(e) => setForm({ ...form, priceUsd: e.target.value })}
                />
              </div>
            </div>

            {isStaff && !editingShipment && (
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label>Assign Driver (Optional)</Label>
                  <NativeSelect
                    value={form.driverId}
                    onChange={(e) => {
                      const d = drivers.find((x) => x.id === e.target.value);
                      setForm({
                        ...form,
                        driverId: e.target.value,
                        vehicleId: d?.assignedVehicleId || form.vehicleId,
                      });
                    }}
                  >
                    <option value="">Unassigned</option>
                    {drivers.map((d) => (
                      <option key={d.id} value={d.id} disabled={d.availability === "ON_LEAVE"}>
                        {d.user.name} ({d.availability.replace("_", " ")})
                      </option>
                    ))}
                  </NativeSelect>
                </div>
                <div className="space-y-1">
                  <Label>Assign Vehicle (Optional)</Label>
                  <NativeSelect
                    value={form.vehicleId}
                    onChange={(e) => setForm({ ...form, vehicleId: e.target.value })}
                  >
                    <option value="">Unassigned</option>
                    {vehicles
                      .filter((v) => v.status !== "RETIRED" && v.status !== "MAINTENANCE")
                      .map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.registrationNumber} — {v.make} {v.model} ({v.status})
                        </option>
                      ))}
                  </NativeSelect>
                </div>
              </div>
            )}

            <div className="space-y-1">
              <Label>Notes</Label>
              <Textarea
                rows={2}
                placeholder="Special handling instructions..."
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setFormOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving} variant="accent">
                {saving ? "Saving..." : editingShipment ? "Save Changes" : "Create Shipment"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Assign Driver Dialog */}
      <Dialog open={Boolean(assignTarget)} onOpenChange={(o) => !o && setAssignTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Assign Driver &amp; Vehicle</DialogTitle>
            <DialogDescription>
              Dispatch {assignTarget?.trackingCode} ({assignTarget?.pickupCity} &rarr;{" "}
              {assignTarget?.deliveryCity}).
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleAssign} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Driver</Label>
              <NativeSelect
                required
                value={assignDriverId}
                onChange={(e) => {
                  const d = drivers.find((x) => x.id === e.target.value);
                  setAssignDriverId(e.target.value);
                  if (d?.assignedVehicleId) setAssignVehicleId(d.assignedVehicleId);
                }}
              >
                <option value="">Select an active driver...</option>
                {drivers.map((d) => (
                  <option key={d.id} value={d.id} disabled={d.availability === "ON_LEAVE"}>
                    {d.user.name} ({d.availability.replace("_", " ")})
                  </option>
                ))}
              </NativeSelect>
            </div>
            <div className="space-y-1.5">
              <Label>Vehicle</Label>
              <NativeSelect
                value={assignVehicleId}
                onChange={(e) => setAssignVehicleId(e.target.value)}
              >
                <option value="">None / Driver Default</option>
                {vehicles
                  .filter((v) => v.status !== "RETIRED" && v.status !== "MAINTENANCE")
                  .map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.registrationNumber} — {v.make} {v.model} ({v.status})
                    </option>
                  ))}
              </NativeSelect>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setAssignTarget(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="secondary">
                Confirm Dispatch
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Tracking History Modal */}
      <Dialog open={Boolean(historyTarget)} onOpenChange={(o) => !o && setHistoryTarget(null)}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>Tracking History — {historyTarget?.trackingCode}</DialogTitle>
            <DialogDescription>
              {historyTarget?.pickupCity} &rarr; {historyTarget?.deliveryCity} ·{" "}
              {historyTarget?._count?.trackingEvents ?? historyEvents.length} event(s) logged
            </DialogDescription>
          </DialogHeader>
          <div className="max-h-[60vh] overflow-y-auto pr-1">
            {historyLoading && historyEvents.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500">Loading tracking history...</p>
            ) : (
              <TrackingHistoryTimeline
                events={historyEvents}
                emptyMessage="No tracking events logged yet for this shipment."
              />
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setHistoryTarget(null)}>
              Close
            </Button>
            {historyTarget && (
              <Button asChild variant="secondary">
                <Link href={`/shipments/${historyTarget.id}`}>Full Details &amp; Map</Link>
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <AlertDialog open={Boolean(deleteTarget)} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete shipment {deleteTarget?.trackingCode}?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently removes the shipment record and its tracking history from PostgreSQL.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
