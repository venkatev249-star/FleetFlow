"use client";
import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import {
  Truck,
  MapPin,
  CheckCircle2,
  Clock,
  Star,
  Navigation,
  ChevronDown,
  ChevronUp,
  History,
} from "lucide-react";
import { toast } from "sonner";
import type { DriverAvailability, ShipmentStatus } from "@prisma/client";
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
import { PageHeader } from "@/components/shared/page-header";
import { DriverStatusBadge, ShipmentStatusBadge } from "@/components/shared/status-badge";
import {
  TrackingHistoryTimeline,
  type TrackingTimelineEvent,
} from "@/components/shared/tracking-timeline";
import { SHIPMENT_STATUS_LABELS } from "@/lib/constants";
import { formatDate } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";
import { useApp } from "@/components/providers/auth-socket-provider";

interface DriverShipment {
  id: string;
  trackingCode: string;
  pickupAddress: string;
  pickupCity: string;
  deliveryAddress: string;
  deliveryCity: string;
  status: ShipmentStatus;
  estimatedDelivery: string;
  packageDescription: string;
  customer: { name: string; phone: string | null };
  trackingEvents: TrackingTimelineEvent[];
  _count?: { trackingEvents: number };
}

interface DriverHistoryShipment {
  id: string;
  trackingCode: string;
  pickupCity: string;
  deliveryCity: string;
  status: ShipmentStatus;
  updatedAt: string;
  delivery?: { recipientName: string | null; proofNotes: string | null; deliveredAt: string | null } | null;
  trackingEvents: TrackingTimelineEvent[];
  _count?: { trackingEvents: number };
}

interface DriverDeliveryData {
  driver: {
    id: string;
    availability: DriverAvailability;
    rating: number;
    totalDeliveries: number;
    onTimeDeliveries: number;
    licenseNumber: string;
    user: { name: string };
    assignedVehicle: { registrationNumber: string; make: string; model: string } | null;
  } | null;
  activeShipments: DriverShipment[];
  history: DriverHistoryShipment[];
}

export default function DriverPortalPage() {
  const { socket } = useApp();
  const [data, setData] = useState<DriverDeliveryData | null>(null);
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [fullEventsMap, setFullEventsMap] = useState<Record<string, TrackingTimelineEvent[]>>({});
  const [historyTarget, setHistoryTarget] = useState<DriverHistoryShipment | null>(null);
  const [historyEvents, setHistoryEvents] = useState<TrackingTimelineEvent[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  const [completeTarget, setCompleteTarget] = useState<DriverShipment | null>(null);
  const [recipientName, setRecipientName] = useState("");
  const [proofNotes, setProofNotes] = useState("");

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/drivers/me/deliveries", { cache: "no-store" });
      if (res.ok) {
        setData(await res.json());
      } else {
        const d = await res.json().catch(() => ({}));
        toast.error(d.error || "Unable to load driver deliveries");
      }
    } catch {
      toast.error("Network error while loading deliveries");
    } finally {
      setLoading(false);
    }
  }, []);

  async function toggleTimeline(s: DriverShipment) {
    if (expandedId === s.id) {
      setExpandedId(null);
      return;
    }
    setExpandedId(s.id);
    const totalCount = s._count?.trackingEvents ?? s.trackingEvents.length;
    if (totalCount > s.trackingEvents.length) {
      try {
        const res = await fetch(`/api/shipments/${s.id}/tracking`, { cache: "no-store" });
        if (res.ok) {
          const payload = await res.json();
          setFullEventsMap((prev) => ({ ...prev, [s.id]: payload.events || [] }));
        }
      } catch {
        // Fallback to already loaded preview events
      }
    }
  }

  async function openHistoryModal(h: DriverHistoryShipment) {
    setHistoryTarget(h);
    setHistoryEvents(h.trackingEvents || []);
    setHistoryLoading(true);
    try {
      const res = await fetch(`/api/shipments/${h.id}/tracking`, { cache: "no-store" });
      if (res.ok) {
        const payload = await res.json();
        setHistoryEvents(payload.events || []);
      }
    } catch {
      toast.error("Unable to refresh full tracking history");
    } finally {
      setHistoryLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, [load]);

  // Real-time synchronization when assignments or statuses change
  useEffect(() => {
    if (!socket) return;
    const onSync = () => load();
    socket.on("shipment:created", onSync);
    socket.on("shipment:updated", onSync);
    socket.on("shipment:tracking", onSync);
    socket.on("driver:availability", onSync);
    return () => {
      socket.off("shipment:created", onSync);
      socket.off("shipment:updated", onSync);
      socket.off("shipment:tracking", onSync);
      socket.off("driver:availability", onSync);
    };
  }, [socket, load]);

  async function updateAvailability(availability: DriverAvailability) {
    try {
      const res = await fetch("/api/drivers/me/availability", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ availability }),
      });
      if (res.ok) {
        toast.success(`Availability updated to ${availability.replace("_", " ")}`);
        load();
      } else {
        const d = await res.json().catch(() => ({}));
        toast.error(d.error || "Failed to update availability");
      }
    } catch {
      toast.error("Network error while updating availability");
    }
  }

  async function advanceStatus(
    shipmentId: string,
    status: ShipmentStatus,
    extra?: { recipientName?: string; proofNotes?: string; locationName?: string }
  ) {
    setUpdatingId(shipmentId);
    try {
      const res = await fetch(`/api/shipments/${shipmentId}/status`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status, ...extra }),
      });
      const d = await res.json().catch(() => ({}));
      if (res.ok) {
        toast.success(`Delivery updated to ${SHIPMENT_STATUS_LABELS[status]}`);
        setCompleteTarget(null);
        setRecipientName("");
        setProofNotes("");
        setFullEventsMap((prev) => {
          const copy = { ...prev };
          delete copy[shipmentId];
          return copy;
        });
        load();
      } else {
        toast.error(d.error || "Update failed");
      }
    } catch {
      toast.error("Network error while updating delivery status");
    } finally {
      setUpdatingId(null);
    }
  }

  if (loading) return <Skeleton className="h-72 rounded-xl" />;

  if (!data?.driver) {
    return (
      <Card className="p-8 text-center">
        <p className="font-semibold text-[#172B4D]">No driver profile linked to this account yet.</p>
        <p className="mt-1 text-sm text-slate-500">Contact your Fleet Manager to complete onboarding.</p>
      </Card>
    );
  }

  const { driver, activeShipments, history } = data;
  const onTimePct =
    driver.totalDeliveries > 0
      ? Math.round((driver.onTimeDeliveries / driver.totalDeliveries) * 100)
      : 100;

  return (
    <div className="space-y-5">
      <PageHeader
        title={`Hello, ${driver.user.name}`}
        description={`License ${driver.licenseNumber} · ${driver.assignedVehicle ? `${driver.assignedVehicle.registrationNumber} (${driver.assignedVehicle.make})` : "No vehicle assigned"}`}
        actions={
          <div className="flex items-center gap-2">
            <DriverStatusBadge status={driver.availability} />
            <NativeSelect
              className="h-9 w-36"
              value={driver.availability}
              onChange={(e) => updateAvailability(e.target.value as DriverAvailability)}
            >
              <option value="AVAILABLE">Available</option>
              <option value="ON_DUTY">On Duty</option>
              <option value="ON_LEAVE">On Leave</option>
              <option value="OFFLINE">Offline</option>
            </NativeSelect>
          </div>
        }
      />

      {/* Mobile-friendly Stats */}
      <div className="grid grid-cols-3 gap-3">
        <Card className="p-4 text-center">
          <Truck className="mx-auto h-5 w-5 text-[#1769AA]" />
          <p className="mt-1 text-xl font-bold text-[#123B63]">{activeShipments.length}</p>
          <p className="text-[11px] text-slate-500">Active</p>
        </Card>
        <Card className="p-4 text-center">
          <CheckCircle2 className="mx-auto h-5 w-5 text-[#20B486]" />
          <p className="mt-1 text-xl font-bold text-[#123B63]">{onTimePct}%</p>
          <p className="text-[11px] text-slate-500">On-Time</p>
        </Card>
        <Card className="p-4 text-center">
          <Star className="mx-auto h-5 w-5 fill-amber-400 text-amber-400" />
          <p className="mt-1 text-xl font-bold text-[#123B63]">{driver.rating.toFixed(1)}</p>
          <p className="text-[11px] text-slate-500">Rating</p>
        </Card>
      </div>

      {/* Active Assigned Deliveries */}
      <div className="space-y-3">
        <h2 className="text-lg font-bold text-[#123B63]">Assigned Deliveries</h2>
        {activeShipments.length === 0 ? (
          <Card className="p-8 text-center text-sm text-slate-500">
            You have no active deliveries assigned right now.
          </Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {activeShipments.map((s) => {
              const isBusy = updatingId === s.id;
              const isExpanded = expandedId === s.id;
              return (
                <Card key={s.id} className="border-l-4 border-l-[#20B486]">
                  <CardHeader className="pb-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-sm font-bold text-[#123B63]">
                        {s.trackingCode}
                      </span>
                      <ShipmentStatusBadge status={s.status} />
                    </div>
                    <CardDescription>{s.packageDescription}</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <div className="rounded-lg bg-[#F5F7FB] p-3 space-y-2 text-xs">
                      <div className="flex items-start gap-2">
                        <MapPin className="mt-0.5 h-3.5 w-3.5 text-[#1769AA] shrink-0" />
                        <div>
                          <span className="font-semibold">Pickup:</span> {s.pickupAddress}
                        </div>
                      </div>
                      <div className="flex items-start gap-2">
                        <Navigation className="mt-0.5 h-3.5 w-3.5 text-[#20B486] shrink-0" />
                        <div>
                          <span className="font-semibold">Dropoff:</span> {s.deliveryAddress}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 text-slate-500">
                        <Clock className="h-3.5 w-3.5" />
                        ETA: {formatDate(s.estimatedDelivery)} · Customer: {s.customer.name}
                      </div>
                    </div>

                    {/* Clear Status Workflow Actions */}
                    <div className="flex flex-wrap gap-2">
                      {s.status === "ASSIGNED" && (
                        <Button
                          variant="accent"
                          className="flex-1"
                          disabled={isBusy}
                          onClick={() =>
                            advanceStatus(s.id, "PICKED_UP", { locationName: s.pickupCity })
                          }
                        >
                          Mark Picked Up
                        </Button>
                      )}
                      {s.status === "PICKED_UP" && (
                        <Button
                          variant="accent"
                          className="flex-1"
                          disabled={isBusy}
                          onClick={() => advanceStatus(s.id, "IN_TRANSIT")}
                        >
                          Start Transit
                        </Button>
                      )}
                      {s.status === "IN_TRANSIT" && (
                        <>
                          <Button
                            variant="accent"
                            className="flex-1"
                            disabled={isBusy}
                            onClick={() => setCompleteTarget(s)}
                          >
                            <CheckCircle2 className="h-4 w-4" />
                            Complete Delivery
                          </Button>
                          <Button
                            variant="secondary"
                            disabled={isBusy}
                            onClick={() =>
                              advanceStatus(s.id, "OUT_FOR_DELIVERY", {
                                locationName: `${s.deliveryCity} (Local Delivery)`,
                              })
                            }
                          >
                            Out for Delivery
                          </Button>
                        </>
                      )}
                      {s.status === "OUT_FOR_DELIVERY" && (
                        <Button
                          variant="accent"
                          className="flex-1"
                          disabled={isBusy}
                          onClick={() => setCompleteTarget(s)}
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          Complete Delivery
                        </Button>
                      )}
                      <Button asChild variant="outline">
                        <Link href={`/shipments/${s.id}`}>Details &amp; Map</Link>
                      </Button>
                    </div>

                    {/* Expandable Tracking History */}
                    <div className="border-t border-slate-100 pt-2">
                      <button
                        type="button"
                        onClick={() => toggleTimeline(s)}
                        className="flex w-full items-center justify-between text-xs font-semibold text-[#1769AA] hover:underline"
                      >
                        <span className="inline-flex items-center gap-1.5">
                          <History className="h-3.5 w-3.5" />
                          Tracking History ({s._count?.trackingEvents ?? s.trackingEvents?.length ?? 0})
                        </span>
                        {isExpanded ? (
                          <ChevronUp className="h-3.5 w-3.5" />
                        ) : (
                          <ChevronDown className="h-3.5 w-3.5" />
                        )}
                      </button>
                      {isExpanded && (
                        <div className="mt-3">
                          <TrackingHistoryTimeline
                            events={fullEventsMap[s.id] || s.trackingEvents || []}
                            compact
                          />
                        </div>
                      )}
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      {/* History */}
      <Card>
        <CardHeader>
          <CardTitle>Delivery History</CardTitle>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-y bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-5 py-3 text-left">Tracking ID</th>
                <th className="px-4 py-3 text-left">Route</th>
                <th className="px-4 py-3 text-left">Status</th>
                <th className="px-4 py-3 text-left">Recipient / POD</th>
                <th className="px-4 py-3 text-right">Date</th>
                <th className="px-5 py-3 text-right">History</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {history.map((h) => (
                <tr key={h.id}>
                  <td className="px-5 py-3 font-mono text-xs font-semibold text-[#1769AA]">
                    <Link href={`/shipments/${h.id}`} className="hover:underline">
                      {h.trackingCode}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-xs">
                    {h.pickupCity} &rarr; {h.deliveryCity}
                  </td>
                  <td className="px-4 py-3">
                    <ShipmentStatusBadge status={h.status} />
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-500">
                    {h.delivery?.recipientName || h.delivery?.proofNotes || "—"}
                  </td>
                  <td className="px-4 py-3 text-right text-xs text-slate-500">
                    {formatDate(h.updatedAt)}
                  </td>
                  <td className="px-5 py-3 text-right">
                    <Button variant="ghost" size="sm" onClick={() => openHistoryModal(h)}>
                      <History className="h-3.5 w-3.5" />
                      History ({h._count?.trackingEvents ?? h.trackingEvents?.length ?? 0})
                    </Button>
                  </td>
                </tr>
              ))}
              {history.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-5 py-6 text-center text-xs text-slate-500">
                    Completed deliveries will appear here.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {/* Tracking History Modal for Completed Deliveries */}
      <Dialog open={Boolean(historyTarget)} onOpenChange={(o) => !o && setHistoryTarget(null)}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>Tracking History — {historyTarget?.trackingCode}</DialogTitle>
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

      {/* Complete Delivery Confirmation Modal */}
      <Dialog open={Boolean(completeTarget)} onOpenChange={(o) => !o && setCompleteTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Complete Delivery — {completeTarget?.trackingCode}</DialogTitle>
            <DialogDescription>
              Confirm delivery to {completeTarget?.deliveryAddress}. This will record a permanent
              Delivered event and notify dispatch &amp; customer.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!completeTarget) return;
              advanceStatus(completeTarget.id, "DELIVERED", {
                locationName: completeTarget.deliveryCity,
                recipientName,
                proofNotes,
              });
            }}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <Label>Recipient Name (Optional)</Label>
              <Input
                placeholder="Name of person receiving package"
                value={recipientName}
                onChange={(e) => setRecipientName(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Delivery Notes / Proof (Optional)</Label>
              <Textarea
                rows={2}
                placeholder="Signed POD, dock number, condition notes..."
                value={proofNotes}
                onChange={(e) => setProofNotes(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCompleteTarget(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={Boolean(updatingId)} variant="accent">
                <CheckCircle2 className="h-4 w-4" />
                {updatingId ? "Completing..." : "Confirm Delivered"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
