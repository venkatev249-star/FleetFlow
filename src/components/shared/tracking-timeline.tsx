"use client";
import React from "react";
import type { ShipmentStatus } from "@prisma/client";
import { MapPin, Clock } from "lucide-react";
import { ShipmentStatusBadge } from "./status-badge";
import { getTrackingEventName } from "@/lib/tracking";
import { formatDateTime } from "@/lib/utils";

export interface TrackingTimelineEvent {
  id: string;
  status: ShipmentStatus;
  latitude: number;
  longitude: number;
  locationName: string;
  speedKmh?: number | null;
  notes?: string | null;
  isSimulated?: boolean;
  recordedAt: string;
}

export function TrackingHistoryTimeline({
  events,
  emptyMessage = "No tracking events have been recorded for this shipment yet.",
  compact = false,
}: {
  events: TrackingTimelineEvent[];
  emptyMessage?: string;
  compact?: boolean;
}) {
  if (!events || events.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50/70 px-4 py-6 text-center text-sm text-slate-500">
        {emptyMessage}
      </div>
    );
  }

  return (
    <div className={compact ? "space-y-3" : "space-y-4"}>
      {events.map((ev, idx) => {
        const eventName = getTrackingEventName(ev);
        return (
          <div key={ev.id} className="flex gap-3">
            <div className="flex flex-col items-center">
              <span
                className={`mt-1.5 h-3 w-3 shrink-0 rounded-full ${
                  idx === 0 ? "bg-[#20B486] ring-4 ring-[#20B486]/15" : "bg-slate-300"
                }`}
              />
              {idx < events.length - 1 && <span className="my-1 w-0.5 flex-1 bg-slate-200" />}
            </div>
            <div className={compact ? "min-w-0 flex-1 pb-2" : "min-w-0 flex-1 pb-3"}>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-[#123B63]">{eventName}</span>
                <ShipmentStatusBadge status={ev.status} />
                {ev.isSimulated && (
                  <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                    Simulated GPS
                  </span>
                )}
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-600">
                <span className="inline-flex items-center gap-1 font-medium">
                  <MapPin className="h-3 w-3 text-[#1769AA]" />
                  {ev.locationName}
                </span>
                <span className="inline-flex items-center gap-1 text-slate-400">
                  <Clock className="h-3 w-3" />
                  {formatDateTime(ev.recordedAt)}
                </span>
              </div>
              {ev.notes && <p className="mt-1 text-xs text-slate-600">{ev.notes}</p>}
              {!compact && (
                <p className="mt-0.5 text-[11px] text-slate-400">
                  Coords: {ev.latitude.toFixed(4)}, {ev.longitude.toFixed(4)}
                  {ev.speedKmh && ev.speedKmh > 0 ? ` · ${ev.speedKmh} km/h` : ""}
                </p>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
