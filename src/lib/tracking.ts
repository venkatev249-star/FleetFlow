import type { Prisma, Role, ShipmentStatus } from "@prisma/client";
import { SHIPMENT_STATUS_LABELS } from "./constants";

/**
 * Valid delivery status workflow:
 * Pending -> Assigned -> Picked Up -> In Transit -> (Out for Delivery ->) Delivered
 * Staff may also cancel non-terminal shipments.
 * Drivers can only progress their assigned shipments forward.
 */
export const ALLOWED_NEXT_STATUSES: Record<ShipmentStatus, ShipmentStatus[]> = {
  PENDING: ["ASSIGNED", "CANCELLED"],
  ASSIGNED: ["PICKED_UP", "CANCELLED"],
  PICKED_UP: ["IN_TRANSIT", "CANCELLED"],
  IN_TRANSIT: ["OUT_FOR_DELIVERY", "DELIVERED", "CANCELLED"],
  OUT_FOR_DELIVERY: ["DELIVERED", "CANCELLED"],
  DELIVERED: [],
  CANCELLED: [],
};

export const DRIVER_ALLOWED_NEXT_STATUSES: Record<ShipmentStatus, ShipmentStatus[]> = {
  PENDING: [],
  ASSIGNED: ["PICKED_UP"],
  PICKED_UP: ["IN_TRANSIT"],
  IN_TRANSIT: ["OUT_FOR_DELIVERY", "DELIVERED"],
  OUT_FOR_DELIVERY: ["DELIVERED"],
  DELIVERED: [],
  CANCELLED: [],
};

export function getAllowedNextStatuses(
  currentStatus: ShipmentStatus,
  role: Role | undefined
): ShipmentStatus[] {
  if (!role) return [];
  if (role === "DRIVER") {
    return DRIVER_ALLOWED_NEXT_STATUSES[currentStatus] || [];
  }
  if (role === "SUPER_ADMIN" || role === "ADMIN" || role === "FLEET_MANAGER") {
    return ALLOWED_NEXT_STATUSES[currentStatus] || [];
  }
  return [];
}

export function validateStatusTransition(params: {
  from: ShipmentStatus;
  to: ShipmentStatus;
  role: Role;
  hasDriver: boolean;
}): { ok: true } | { ok: false; error: string } {
  const { from, to, role, hasDriver } = params;

  if (from === to) {
    return {
      ok: false,
      error: `Shipment is already marked as ${SHIPMENT_STATUS_LABELS[from]}.`,
    };
  }

  if (from === "DELIVERED" || from === "CANCELLED") {
    return {
      ok: false,
      error: `Cannot change status of a ${SHIPMENT_STATUS_LABELS[from].toLowerCase()} shipment.`,
    };
  }

  if (role === "DRIVER") {
    if (to === "CANCELLED") {
      return {
        ok: false,
        error: "Only Administrators or Fleet Managers can cancel a shipment.",
      };
    }
    const allowed = DRIVER_ALLOWED_NEXT_STATUSES[from] || [];
    if (!allowed.includes(to)) {
      return {
        ok: false,
        error: `Invalid transition from ${SHIPMENT_STATUS_LABELS[from]} to ${SHIPMENT_STATUS_LABELS[to]}. Allowed next step(s): ${
          allowed.length ? allowed.map((s) => SHIPMENT_STATUS_LABELS[s]).join(", ") : "none"
        }.`,
      };
    }
    return { ok: true };
  }

  const allowed = ALLOWED_NEXT_STATUSES[from] || [];
  if (!allowed.includes(to)) {
    return {
      ok: false,
      error: `Invalid transition from ${SHIPMENT_STATUS_LABELS[from]} to ${SHIPMENT_STATUS_LABELS[to]}. Allowed next step(s): ${
        allowed.length ? allowed.map((s) => SHIPMENT_STATUS_LABELS[s]).join(", ") : "none"
      }.`,
    };
  }

  if (to === "ASSIGNED" && !hasDriver) {
    return {
      ok: false,
      error: "Assign a driver before setting the shipment status to Assigned.",
    };
  }

  if (
    (to === "PICKED_UP" || to === "IN_TRANSIT" || to === "OUT_FOR_DELIVERY") &&
    !hasDriver
  ) {
    return {
      ok: false,
      error: `Assign a driver before moving the shipment to ${SHIPMENT_STATUS_LABELS[to]}.`,
    };
  }

  return { ok: true };
}

export const TRACKING_EVENT_NAMES: Record<ShipmentStatus, string> = {
  PENDING: "Shipment Created",
  ASSIGNED: "Driver Assigned",
  PICKED_UP: "Package Picked Up",
  IN_TRANSIT: "In Transit",
  OUT_FOR_DELIVERY: "Out for Delivery",
  DELIVERED: "Delivered",
  CANCELLED: "Shipment Cancelled",
};

/**
 * Derives a clear human-readable event name from an existing ShipmentTracking row
 * without altering the Prisma schema.
 */
export function getTrackingEventName(event: {
  status: ShipmentStatus;
  locationName?: string | null;
  notes?: string | null;
}): string {
  const loc = (event.locationName || "").toLowerCase();
  const notes = (event.notes || "").toLowerCase();

  if (notes.includes("reassigned to driver") || loc.includes("driver reassigned")) {
    return "Driver Reassigned";
  }
  if (notes.includes("unassigned") || loc.includes("driver unassigned")) {
    return "Driver Unassigned";
  }
  if (loc.includes("order created") || notes.includes("shipment created")) {
    return "Shipment Created";
  }
  if (notes.includes("assigned to driver") || loc.includes("driver assigned")) {
    return "Driver Assigned";
  }
  if (notes.includes("simulated gps") || loc.includes("simulated gps")) {
    return "Location Update";
  }
  if (notes.includes("manual location") || notes.includes("checkpoint")) {
    return "Checkpoint Reached";
  }
  return TRACKING_EVENT_NAMES[event.status] || SHIPMENT_STATUS_LABELS[event.status];
}

export async function recordTrackingEvent(
  tx: Prisma.TransactionClient,
  params: {
    shipmentId: string;
    status: ShipmentStatus;
    latitude: number;
    longitude: number;
    locationName: string;
    notes?: string | null;
    speedKmh?: number;
    heading?: number;
    isSimulated?: boolean;
    recordedAt?: Date;
  }
) {
  return tx.shipmentTracking.create({
    data: {
      shipmentId: params.shipmentId,
      status: params.status,
      latitude: params.latitude,
      longitude: params.longitude,
      locationName: params.locationName,
      notes: params.notes ?? null,
      speedKmh: params.speedKmh ?? 0,
      heading: params.heading ?? 0,
      isSimulated: params.isSimulated ?? false,
      recordedAt: params.recordedAt ?? new Date(),
    },
  });
}

/**
 * Normalizes tracking notes so details like actor, driver, recipient, and proof
 * are stored consistently using existing schema fields.
 */
export function buildTrackingNotes(parts: Array<string | null | undefined>): string | null {
  const cleaned = parts.map((p) => (p || "").trim()).filter(Boolean);
  return cleaned.length > 0 ? cleaned.join(" · ") : null;
}

export const CORE_WORKFLOW_STEPS: ShipmentStatus[] = [
  "PENDING",
  "ASSIGNED",
  "PICKED_UP",
  "IN_TRANSIT",
  "DELIVERED",
];
