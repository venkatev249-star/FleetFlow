"use client";
import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  MapPin,
  Truck,
  User,
  Package,
  Clock,
  Navigation,
  CheckCircle2,
  UserPlus,
  AlertTriangle,
} from "lucide-react";
import { toast } from "sonner";
import type { DriverAvailability, ShipmentPriority, ShipmentStatus } from "@prisma/client";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { NativeSelect } from "@/components/ui/native-select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { LeafletMap, type MapMarker, type MapPolyline } from "@/components/maps/leaflet-map";
import {
  DriverStatusBadge,
  PriorityBadge,
  ShipmentStatusBadge,
} from "@/components/shared/status-badge";
import {
  TrackingHistoryTimeline,
  type TrackingTimelineEvent,
} from "@/components/shared/tracking-timeline";
import { SHIPMENT_STATUS_FLOW, SHIPMENT_STATUS_LABELS } from "@/lib/constants";
import { getAllowedNextStatuses } from "@/lib/tracking";
import { formatCurrency, formatDate, formatDateTime } from "@/lib/utils";
import { useApp } from "@/components/providers/auth-socket-provider";

interface ShipmentDetail {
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
  dimensions: string | null;
  priority: ShipmentPriority;
  status: ShipmentStatus;
  estimatedDelivery: string;
  actualDelivery: string | null;
  priceUsd: number;
  notes: string | null;
  customer: { name: string; email: string; company: string | null };
  driver: {
    id: string;
    licenseNumber: string;
    availability: DriverAvailability;
    user: { id: string; name: string; email: string; phone: string | null; role: string; isActive: boolean };
  } | null;
  vehicle: { id: string; registrationNumber: string; make: string; model: string; vehicleType: string } | null;
  delivery: {
    recipientName: string | null;
    proofNotes: string | null;
    deliveredAt: string | null;
    pickedUpAt: string | null;
  } | null;
  trackingEvents: TrackingTimelineEvent[];
}

interface DriverOption {
  id: string;
  licenseNumber: string;
  availability: DriverAvailability;
  assignedVehicleId: string | null;
  user: { name: string; email: string; isActive: boolean; role: string };
}

interface VehicleOption {
  id: string;
  registrationNumber: string;
  make: string;
  model: string;
  status: string;
}

export default function ShipmentDetailPage() {
  const params = useParams<{ id: string }>();
  const { user, socket } = useApp();
  const isStaff =
    user?.role === "SUPER_ADMIN" || user?.role === "ADMIN" || user?.role === "FLEET_MANAGER";
  const canManage = isStaff || user?.role === "DRIVER";

  const [shipment, setShipment] = useState<ShipmentDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [newStatus, setNewStatus] = useState<ShipmentStatus | "">("");
  const [statusNotes, setStatusNotes] = useState("");
  const [locationName, setLocationName] = useState("");
  const [recipientName, setRecipientName] = useState("");
  const [updating, setUpdating] = useState(false);

  const [completeOpen, setCompleteOpen] = useState(false);
  const [proofRecipient, setProofRecipient] = useState("");
  const [proofNotes, setProofNotes] = useState("");

  const [assignOpen, setAssignOpen] = useState(false);
  const [drivers, setDrivers] = useState<DriverOption[]>([]);
  const [vehicles, setVehicles] = useState<VehicleOption[]>([]);
  const [assignDriverId, setAssignDriverId] = useState("");
  const [assignVehicleId, setAssignVehicleId] = useState("");
  const [assigning, setAssigning] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/shipments/${params.id}`, { cache: "no-store" });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        toast.error(data.error || "Unable to load shipment");
        return;
      }
      const data = await res.json();
      setShipment(data.shipment);
      const nextOpts = getAllowedNextStatuses(data.shipment.status, user?.role);
      setNewStatus(nextOpts[0] || "");
    } catch {
      toast.error("Network error while loading shipment details");
    } finally {
      setLoading(false);
    }
  }, [params.id, user?.role]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!socket || !params.id) return;
    socket.emit("shipment:subscribe", params.id);
    const onUpdate = (payload?: { shipmentId?: string }) => {
      if (!payload?.shipmentId || payload.shipmentId === params.id) {
        load();
      }
    };
    socket.on("shipment:tracking", onUpdate);
    socket.on("shipment:updated", onUpdate);
    return () => {
      socket.emit("shipment:unsubscribe", params.id);
      socket.off("shipment:tracking", onUpdate);
      socket.off("shipment:updated", onUpdate);
    };
  }, [socket, params.id, load]);

  async function openAssignDialog() {
    if (!shipment) return;
    setAssignDriverId(
      shipment.driver?.user.isActive && shipment.driver.user.role === "DRIVER"
        ? shipment.driver.id
        : ""
    );
    setAssignVehicleId(shipment.vehicle?.id || "");
    setAssignOpen(true);
    try {
      const [dRes, vRes] = await Promise.all([
        fetch("/api/drivers?activeOnly=true", { cache: "no-store" }),
        fetch("/api/vehicles", { cache: "no-store" }),
      ]);
      if (dRes.ok) {
        const dData = await dRes.json();
        setDrivers(dData.drivers || []);
      }
      if (vRes.ok) {
        const vData = await vRes.json();
        setVehicles(vData.vehicles || []);
      }
    } catch {
      toast.error("Could not refresh drivers list");
    }
  }

  async function handleAssign(e: React.FormEvent) {
    e.preventDefault();
    if (!shipment || !assignDriverId) return;
    setAssigning(true);
    try {
      const res = await fetch(`/api/shipments/${shipment.id}/assign`, {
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
      toast.success("Driver assignment saved and tracking event logged");
      setAssignOpen(false);
      load();
    } catch {
      toast.error("Network error while assigning driver");
    } finally {
      setAssigning(false);
    }
  }

  async function submitStatusChange(
    status: ShipmentStatus,
    extra?: { locationName?: string; notes?: string; recipientName?: string; proofNotes?: string }
  ) {
    if (!shipment) return;
    setUpdating(true);
    try {
      const res = await fetch(`/api/shipments/${shipment.id}/status`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status,
          locationName: extra?.locationName || undefined,
          notes: extra?.notes || undefined,
          recipientName: extra?.recipientName || undefined,
          proofNotes: extra?.proofNotes || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Update failed");
        return;
      }
      toast.success(`Status updated to ${SHIPMENT_STATUS_LABELS[status]}`);
      setStatusNotes("");
      setLocationName("");
      setRecipientName("");
      setCompleteOpen(false);
      setProofRecipient("");
      setProofNotes("");
      load();
    } catch {
      toast.error("Network error while updating shipment status");
    } finally {
      setUpdating(false);
    }
  }

  async function handleStatusUpdate(e: React.FormEvent) {
    e.preventDefault();
    if (!newStatus) return;
    await submitStatusChange(newStatus, {
      locationName,
      notes: statusNotes,
      recipientName: newStatus === "DELIVERED" ? recipientName : undefined,
    });
  }

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-[380px] rounded-xl" />
      </div>
    );
  }

  if (!shipment) {
    return (
      <div className="rounded-xl bg-white p-8 text-center">
        <p className="font-semibold text-[#172B4D]">Shipment not found or access denied.</p>
        <Button asChild variant="outline" className="mt-4">
          <Link href={user?.role === "DRIVER" ? "/driver-portal" : user?.role === "CUSTOMER" ? "/customer-portal" : "/shipments"}>
            Back
          </Link>
        </Button>
      </div>
    );
  }

  const latest = shipment.trackingEvents[0];
  const allowedNext = getAllowedNextStatuses(shipment.status, user?.role);
  const canCompleteDelivery = canManage && allowedNext.includes("DELIVERED");
  const isDriverMismatch = Boolean(
    shipment.driver && (!shipment.driver.user.isActive || shipment.driver.user.role !== "DRIVER")
  );
  const canAssignHere =
    isStaff && shipment.status !== "DELIVERED" && shipment.status !== "CANCELLED";

  const markers: MapMarker[] = [
    {
      id: "pickup",
      lat: shipment.pickupLat,
      lng: shipment.pickupLng,
      title: `Pickup: ${shipment.pickupCity}`,
      subtitle: shipment.pickupAddress,
      kind: "pickup",
    },
    {
      id: "dest",
      lat: shipment.deliveryLat,
      lng: shipment.deliveryLng,
      title: `Destination: ${shipment.deliveryCity}`,
      subtitle: shipment.deliveryAddress,
      kind: "destination",
    },
  ];
  if (latest) {
    markers.push({
      id: "current",
      lat: latest.latitude,
      lng: latest.longitude,
      title: shipment.trackingCode,
      subtitle: latest.locationName,
      kind: "vehicle",
      isSimulated: latest.isSimulated,
    });
  }

  const polylines: MapPolyline[] = [
    {
      id: "route-line",
      positions: [
        [shipment.pickupLat, shipment.pickupLng],
        ...(latest ? ([[latest.latitude, latest.longitude]] as [number, number][]) : []),
        [shipment.deliveryLat, shipment.deliveryLng],
      ],
      color: "#1769AA",
      dashed: true,
    },
  ];

  const currentStepIdx = SHIPMENT_STATUS_FLOW.indexOf(shipment.status);
  const backHref =
    user?.role === "DRIVER"
      ? "/driver-portal"
      : user?.role === "CUSTOMER"
        ? "/customer-portal"
        : "/shipments";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Button asChild variant="outline" size="icon">
            <Link href={backHref}>
              <ArrowLeft className="h-4 w-4" />
            </Link>
          </Button>
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="font-mono text-xl font-bold text-[#123B63]">{shipment.trackingCode}</h1>
              <ShipmentStatusBadge status={shipment.status} />
              <PriorityBadge priority={shipment.priority} />
            </div>
            <p className="text-sm text-slate-500">
              {shipment.pickupCity} &rarr; {shipment.deliveryCity} · Customer: {shipment.customer.name}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          {canCompleteDelivery && (
            <Button variant="accent" onClick={() => setCompleteOpen(true)} disabled={updating}>
              <CheckCircle2 className="h-4 w-4" />
              Complete Delivery
            </Button>
          )}
          <div className="text-right">
            <p className="text-xs text-slate-500">Shipment Value</p>
            <p className="text-xl font-bold text-[#123B63]">{formatCurrency(shipment.priceUsd)}</p>
          </div>
        </div>
      </div>

      {/* Progress Tracker */}
      <Card>
        <CardContent className="pt-6">
          {shipment.status === "CANCELLED" ? (
            <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              This shipment has been cancelled. Delivery progress is closed.
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
              {SHIPMENT_STATUS_FLOW.map((step, i) => {
                const done = currentStepIdx >= i;
                return (
                  <div key={step} className="text-center">
                    <div
                      className={`mx-auto h-2.5 rounded-full transition-colors ${
                        done ? "bg-[#20B486]" : "bg-slate-200"
                      }`}
                    />
                    <p
                      className={`mt-2 text-xs font-medium ${
                        done ? "text-[#123B63]" : "text-slate-400"
                      }`}
                    >
                      {SHIPMENT_STATUS_LABELS[step]}
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-5 lg:grid-cols-12">
        {/* Map + Timeline */}
        <div className="space-y-5 lg:col-span-8">
          <Card className="overflow-hidden">
            <CardHeader className="flex flex-row items-center justify-between pb-3">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Navigation className="h-4 w-4 text-[#20B486]" />
                  Route &amp; Live Location
                </CardTitle>
                <CardDescription>
                  {latest ? `Last updated: ${formatDateTime(latest.recordedAt)}` : "Awaiting GPS ping"}
                </CardDescription>
              </div>
              {latest?.isSimulated && (
                <span className="rounded-full border border-amber-300 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800">
                  Simulated GPS
                </span>
              )}
            </CardHeader>
            <CardContent className="p-0">
              <LeafletMap markers={markers} polylines={polylines} className="h-[360px] w-full" />
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle>Tracking &amp; Delivery History</CardTitle>
                <CardDescription>
                  Permanent event timeline recorded in PostgreSQL ({shipment.trackingEvents.length} event
                  {shipment.trackingEvents.length === 1 ? "" : "s"})
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              <TrackingHistoryTimeline
                events={shipment.trackingEvents}
                emptyMessage="No tracking events logged yet. New lifecycle changes (assignment, pickup, transit, delivery) will be recorded here automatically."
              />
            </CardContent>
          </Card>
        </div>

        {/* Side Info & Controls */}
        <div className="space-y-5 lg:col-span-4">
          {canManage && allowedNext.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>Update Status</CardTitle>
                <CardDescription>
                  Valid next step(s) in workflow · synced live across portals
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleStatusUpdate} className="space-y-3">
                  <div className="space-y-1">
                    <Label>Next Status</Label>
                    <NativeSelect
                      value={newStatus}
                      onChange={(e) => setNewStatus(e.target.value as ShipmentStatus)}
                    >
                      {allowedNext.map((st) => (
                        <option key={st} value={st}>
                          {SHIPMENT_STATUS_LABELS[st]}
                        </option>
                      ))}
                    </NativeSelect>
                  </div>
                  <div className="space-y-1">
                    <Label>Current Location</Label>
                    <Input
                      placeholder="e.g., Cleveland Distribution Hub"
                      value={locationName}
                      onChange={(e) => setLocationName(e.target.value)}
                    />
                  </div>
                  {newStatus === "DELIVERED" && (
                    <div className="space-y-1">
                      <Label>Recipient Name (Optional)</Label>
                      <Input
                        placeholder="Signed by..."
                        value={recipientName}
                        onChange={(e) => setRecipientName(e.target.value)}
                      />
                    </div>
                  )}
                  <div className="space-y-1">
                    <Label>Notes / Details</Label>
                    <Input
                      placeholder="Checkpoint or delivery note"
                      value={statusNotes}
                      onChange={(e) => setStatusNotes(e.target.value)}
                    />
                  </div>
                  <Button type="submit" disabled={updating || !newStatus} className="w-full" variant="accent">
                    {updating ? "Updating..." : "Save Status Update"}
                  </Button>
                </form>
              </CardContent>
            </Card>
          )}

          {canManage && allowedNext.length === 0 && (
            <Card className="bg-slate-50/70">
              <CardContent className="p-4 text-xs text-slate-600">
                {shipment.status === "PENDING" && user?.role === "DRIVER"
                  ? "This shipment is waiting for dispatch assignment."
                  : `This shipment is ${SHIPMENT_STATUS_LABELS[shipment.status].toLowerCase()}. No further status transitions are available.`}
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle>Cargo &amp; Schedule</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="flex items-start gap-2.5">
                <Package className="mt-0.5 h-4 w-4 text-[#1769AA] shrink-0" />
                <div>
                  <p className="font-medium text-[#172B4D]">{shipment.packageDescription}</p>
                  <p className="text-xs text-slate-500">
                    {shipment.weightKg} kg {shipment.dimensions ? `· ${shipment.dimensions}` : ""}
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <MapPin className="mt-0.5 h-4 w-4 text-[#20B486] shrink-0" />
                <div>
                  <p className="text-xs text-slate-500">Pickup</p>
                  <p className="text-xs font-medium text-[#172B4D]">{shipment.pickupAddress}</p>
                  <p className="mt-2 text-xs text-slate-500">Delivery</p>
                  <p className="text-xs font-medium text-[#172B4D]">{shipment.deliveryAddress}</p>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <Clock className="mt-0.5 h-4 w-4 text-amber-500 shrink-0" />
                <div>
                  <p className="text-xs text-slate-500">Estimated Delivery</p>
                  <p className="text-xs font-semibold text-[#172B4D]">
                    {formatDate(shipment.estimatedDelivery)}
                  </p>
                  {shipment.actualDelivery && (
                    <p className="mt-1 text-xs text-[#147A5A]">
                      Delivered: {formatDateTime(shipment.actualDelivery)}
                    </p>
                  )}
                  {shipment.delivery?.recipientName && (
                    <p className="mt-0.5 text-xs text-slate-600">
                      Recipient: {shipment.delivery.recipientName}
                    </p>
                  )}
                  {shipment.delivery?.proofNotes && (
                    <p className="mt-0.5 text-xs text-slate-500">
                      POD: {shipment.delivery.proofNotes}
                    </p>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>Dispatch Assignment</CardTitle>
              {canAssignHere && (
                <Button size="sm" variant="outline" onClick={openAssignDialog}>
                  <UserPlus className="h-3.5 w-3.5" />
                  {shipment.driver ? "Reassign" : "Assign"}
                </Button>
              )}
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="flex items-start gap-2.5">
                <User className="mt-0.5 h-4 w-4 text-[#123B63]" />
                <div className="min-w-0 flex-1">
                  <p className="text-xs text-slate-500">Driver</p>
                  {shipment.driver ? (
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        {isStaff ? (
                          <Link
                            href={`/drivers/${shipment.driver.id}`}
                            className="font-semibold text-[#1769AA] hover:underline"
                          >
                            {shipment.driver.user.name}
                          </Link>
                        ) : (
                          <p className="font-medium text-[#172B4D]">{shipment.driver.user.name}</p>
                        )}
                        <DriverStatusBadge status={shipment.driver.availability} />
                      </div>
                      <p className="text-xs text-slate-500">{shipment.driver.licenseNumber}</p>
                      {isDriverMismatch && (
                        <div className="mt-1.5 flex items-start gap-1.5 rounded-md border border-amber-200 bg-amber-50 p-2 text-[11px] text-amber-800">
                          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                          <span>
                            Linked driver account is{" "}
                            {!shipment.driver.user.isActive
                              ? "deactivated"
                              : `assigned role ${shipment.driver.user.role}`}{" "}
                            and may not appear in active driver dropdowns.
                          </span>
                        </div>
                      )}
                    </div>
                  ) : (
                    <p className="font-medium text-slate-500">Not assigned yet</p>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-2.5">
                <Truck className="h-4 w-4 text-[#1769AA]" />
                <div>
                  <p className="text-xs text-slate-500">Vehicle</p>
                  <p className="font-medium text-[#172B4D]">
                    {shipment.vehicle
                      ? `${shipment.vehicle.registrationNumber} · ${shipment.vehicle.make} ${shipment.vehicle.model}`
                      : "Not assigned yet"}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Assign / Reassign Driver Dialog */}
      <Dialog open={assignOpen} onOpenChange={setAssignOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{shipment.driver ? "Reassign Driver" : "Assign Driver"}</DialogTitle>
            <DialogDescription>
              Only active accounts with the Driver role appear below.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleAssign} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Active Driver</Label>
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
                    {d.user.name} ({d.availability.replace("_", " ")}) — {d.licenseNumber}
                  </option>
                ))}
              </NativeSelect>
              {drivers.length === 0 && (
                <p className="text-xs text-amber-700">
                  No active drivers available. Add or activate a driver in the Drivers page first.
                </p>
              )}
            </div>
            <div className="space-y-1.5">
              <Label>Vehicle (Optional)</Label>
              <NativeSelect
                value={assignVehicleId}
                onChange={(e) => setAssignVehicleId(e.target.value)}
              >
                <option value="">Use Driver Default / None</option>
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
              <Button type="button" variant="outline" onClick={() => setAssignOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={assigning || !assignDriverId} variant="secondary">
                {assigning ? "Saving..." : "Confirm Assignment"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Complete Delivery Confirmation Dialog */}
      <Dialog open={completeOpen} onOpenChange={setCompleteOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Complete Delivery — {shipment.trackingCode}</DialogTitle>
            <DialogDescription>
              Confirm delivery to {shipment.deliveryAddress}. A permanent tracking event will be
              recorded and synced across all portals.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              submitStatusChange("DELIVERED", {
                locationName: shipment.deliveryCity,
                recipientName: proofRecipient,
                proofNotes,
              });
            }}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <Label>Recipient Name (Optional)</Label>
              <Input
                placeholder="Name of person who received shipment"
                value={proofRecipient}
                onChange={(e) => setProofRecipient(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Proof / Delivery Notes (Optional)</Label>
              <Textarea
                rows={2}
                placeholder="Left at loading dock #2, signed POD..."
                value={proofNotes}
                onChange={(e) => setProofNotes(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCompleteOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={updating} variant="accent">
                <CheckCircle2 className="h-4 w-4" />
                {updating ? "Completing..." : "Confirm Delivered"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
