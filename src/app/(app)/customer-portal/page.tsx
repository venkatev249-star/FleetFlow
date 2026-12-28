"use client";
import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { Package, Plus, MessageSquare, Clock, CheckCircle2, Truck, History } from "lucide-react";
import { toast } from "sonner";
import type { FeedbackCategory, ShipmentStatus } from "@prisma/client";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { NativeSelect } from "@/components/ui/native-select";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { PageHeader } from "@/components/shared/page-header";
import { ShipmentStatusBadge } from "@/components/shared/status-badge";
import {
  TrackingHistoryTimeline,
  type TrackingTimelineEvent,
} from "@/components/shared/tracking-timeline";
import { formatCurrency, formatDate } from "@/lib/utils";
import { useApp } from "@/components/providers/auth-socket-provider";

interface MyShipment {
  id: string;
  trackingCode: string;
  pickupCity: string;
  deliveryCity: string;
  status: ShipmentStatus;
  estimatedDelivery: string;
  priceUsd: number;
  trackingEvents?: TrackingTimelineEvent[];
  _count?: { trackingEvents: number };
}

export default function CustomerPortalPage() {
  const { user, socket } = useApp();
  const [shipments, setShipments] = useState<MyShipment[]>([]);
  const [selectedTimelineShipment, setSelectedTimelineShipment] = useState<MyShipment | null>(null);
  const [timelineEvents, setTimelineEvents] = useState<TrackingTimelineEvent[]>([]);
  const [timelineLoading, setTimelineLoading] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [fbForm, setFbForm] = useState({
    shipmentId: "",
    rating: "5",
    category: "DELIVERY_SPEED" as FeedbackCategory,
    comment: "",
  });

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/shipments?limit=50", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setShipments(data.shipments || []);
      }
    } catch {
      toast.error("Failed to load shipments");
    }
  }, []);

  async function openHistory(shipment: MyShipment) {
    setSelectedTimelineShipment(shipment);
    setTimelineEvents(shipment.trackingEvents || []);
    setTimelineLoading(true);
    try {
      const res = await fetch(`/api/shipments/${shipment.id}/tracking`, { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setTimelineEvents(data.events || []);
      } else {
        const data = await res.json().catch(() => ({}));
        toast.error(data.error || "Unable to load full tracking history");
      }
    } catch {
      toast.error("Network error while loading tracking history");
    } finally {
      setTimelineLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, [load]);

  // Live updates when status or driver changes
  useEffect(() => {
    if (!socket) return;
    const onSync = () => load();
    socket.on("shipment:created", onSync);
    socket.on("shipment:updated", onSync);
    socket.on("shipment:tracking", onSync);
    return () => {
      socket.off("shipment:created", onSync);
      socket.off("shipment:updated", onSync);
      socket.off("shipment:tracking", onSync);
    };
  }, [socket, load]);

  async function submitFeedback(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/feedback", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...fbForm,
        rating: Number(fbForm.rating),
        shipmentId: fbForm.shipmentId || null,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      toast.error(data.error || "Failed to submit feedback");
      return;
    }
    toast.success("Thank you for your feedback!");
    setFeedbackOpen(false);
    setFbForm({ shipmentId: "", rating: "5", category: "DELIVERY_SPEED", comment: "" });
  }

  const active = shipments.filter((s) => !["DELIVERED", "CANCELLED"].includes(s.status));
  const delivered = shipments.filter((s) => s.status === "DELIVERED");
  const pending = shipments.filter((s) => s.status === "PENDING");

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Welcome, ${user?.name || "Customer"}`}
        description="Track your shipments, request new deliveries, and share service feedback."
        actions={
          <>
            <Button variant="outline" onClick={() => setFeedbackOpen(true)}>
              <MessageSquare className="h-4 w-4" />
              Submit Feedback
            </Button>
            <Button asChild variant="accent">
              <Link href="/shipments">
                <Plus className="h-4 w-4" />
                Request Shipment
              </Link>
            </Button>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <Card className="p-5 flex items-center gap-4">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#1769AA]/10 text-[#1769AA]">
            <Truck className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs uppercase text-slate-500 font-medium">Active Shipments</p>
            <p className="text-2xl font-bold text-[#123B63]">{active.length}</p>
          </div>
        </Card>
        <Card className="p-5 flex items-center gap-4">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
            <Clock className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs uppercase text-slate-500 font-medium">Pending Approval</p>
            <p className="text-2xl font-bold text-[#123B63]">{pending.length}</p>
          </div>
        </Card>
        <Card className="p-5 flex items-center gap-4">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#20B486]/15 text-[#147A5A]">
            <CheckCircle2 className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs uppercase text-slate-500 font-medium">Delivered Orders</p>
            <p className="text-2xl font-bold text-[#123B63]">{delivered.length}</p>
          </div>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Package className="h-4 w-4 text-[#1769AA]" />
              Your Shipments
            </CardTitle>
            <CardDescription>Only orders belonging to your account are displayed</CardDescription>
          </div>
          <Button asChild variant="outline" size="sm">
            <Link href="/tracking">Live Map View</Link>
          </Button>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-y bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-5 py-3 text-left">Tracking ID</th>
                <th className="px-4 py-3 text-left">Route</th>
                <th className="px-4 py-3 text-left">Status</th>
                <th className="px-4 py-3 text-left">Est. Delivery</th>
                <th className="px-4 py-3 text-right">Amount</th>
                <th className="px-5 py-3 text-right">History</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {shipments.map((s) => (
                <tr key={s.id} className="hover:bg-[#F5F7FB]">
                  <td className="px-5 py-3 font-mono text-xs font-bold text-[#1769AA]">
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
                  <td className="px-4 py-3 text-xs text-slate-600">
                    {formatDate(s.estimatedDelivery)}
                  </td>
                  <td className="px-4 py-3 text-right text-xs font-semibold">
                    {formatCurrency(s.priceUsd)}
                  </td>
                  <td className="px-5 py-3 text-right">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => openHistory(s)}
                    >
                      <History className="h-3.5 w-3.5" />
                      History ({s._count?.trackingEvents ?? s.trackingEvents?.length ?? 0})
                    </Button>
                  </td>
                </tr>
              ))}
              {shipments.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-sm text-slate-500">
                    No shipments yet. Click &ldquo;Request Shipment&rdquo; to book your first delivery!
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {/* Shipment Tracking History Modal */}
      <Dialog
        open={Boolean(selectedTimelineShipment)}
        onOpenChange={(o) => !o && setSelectedTimelineShipment(null)}
      >
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>
              Tracking History — {selectedTimelineShipment?.trackingCode}
            </DialogTitle>
          </DialogHeader>
          <div className="max-h-[60vh] overflow-y-auto pr-1">
            {timelineLoading && timelineEvents.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500">Loading tracking history...</p>
            ) : (
              <TrackingHistoryTimeline
                events={timelineEvents}
                emptyMessage="No tracking events logged yet for this shipment."
              />
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setSelectedTimelineShipment(null)}>
              Close
            </Button>
            {selectedTimelineShipment && (
              <Button asChild variant="secondary">
                <Link href={`/shipments/${selectedTimelineShipment.id}`}>Full Details &amp; Map</Link>
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={feedbackOpen} onOpenChange={setFeedbackOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Submit Feedback</DialogTitle>
          </DialogHeader>
          <form onSubmit={submitFeedback} className="space-y-3">
            <div className="space-y-1">
              <Label>Related Shipment (Optional)</Label>
              <NativeSelect
                value={fbForm.shipmentId}
                onChange={(e) => setFbForm({ ...fbForm, shipmentId: e.target.value })}
              >
                <option value="">General Feedback</option>
                {shipments.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.trackingCode} ({s.deliveryCity})
                  </option>
                ))}
              </NativeSelect>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Rating (1-5)</Label>
                <Input
                  type="number"
                  min={1}
                  max={5}
                  required
                  value={fbForm.rating}
                  onChange={(e) => setFbForm({ ...fbForm, rating: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label>Category</Label>
                <NativeSelect
                  value={fbForm.category}
                  onChange={(e) => setFbForm({ ...fbForm, category: e.target.value as FeedbackCategory })}
                >
                  <option value="DELIVERY_SPEED">Delivery Speed</option>
                  <option value="DRIVER_SERVICE">Driver Service</option>
                  <option value="TRACKING">Tracking Experience</option>
                  <option value="PACKAGING">Packaging Condition</option>
                  <option value="GENERAL">General</option>
                </NativeSelect>
              </div>
            </div>
            <div className="space-y-1">
              <Label>Comment</Label>
              <Textarea
                rows={3}
                required
                placeholder="Tell us how we performed..."
                value={fbForm.comment}
                onChange={(e) => setFbForm({ ...fbForm, comment: e.target.value })}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setFeedbackOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="accent">
                Send Feedback
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
