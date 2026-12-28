"use client";
import { cn } from "@/lib/utils";
import {
  SHIPMENT_STATUS_COLORS,
  SHIPMENT_STATUS_LABELS,
  SHIPMENT_PRIORITY_COLORS,
  DRIVER_AVAILABILITY_COLORS,
  VEHICLE_STATUS_COLORS,
  WAREHOUSE_STATUS_COLORS,
  ROUTE_STATUS_COLORS,
  MAINTENANCE_STATUS_COLORS,
  ROLE_COLORS,
  ROLE_LABELS,
} from "@/lib/constants";
import type {
  Role,
  ShipmentStatus,
  ShipmentPriority,
  DriverAvailability,
  VehicleStatus,
  WarehouseStatus,
  RouteStatus,
  MaintenanceStatus,
} from "@prisma/client";

function BasePill({ className, label }: { className: string; label: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap",
        className
      )}
    >
      {label}
    </span>
  );
}

function humanize(val: string) {
  return val
    .toLowerCase()
    .split("_")
    .map((s) => s.charAt(0).toUpperCase() + s.slice(1))
    .join(" ");
}

export function ShipmentStatusBadge({ status }: { status: ShipmentStatus }) {
  return (
    <BasePill
      className={SHIPMENT_STATUS_COLORS[status] || "bg-slate-100 text-slate-700 border-slate-200"}
      label={SHIPMENT_STATUS_LABELS[status] || humanize(status)}
    />
  );
}

export function PriorityBadge({ priority }: { priority: ShipmentPriority }) {
  return (
    <BasePill
      className={SHIPMENT_PRIORITY_COLORS[priority] || "bg-slate-100 text-slate-700 border-slate-200"}
      label={humanize(priority)}
    />
  );
}

export function DriverStatusBadge({ status }: { status: DriverAvailability }) {
  return (
    <BasePill
      className={DRIVER_AVAILABILITY_COLORS[status] || "bg-slate-100 text-slate-700 border-slate-200"}
      label={humanize(status)}
    />
  );
}

export function VehicleStatusBadge({ status }: { status: VehicleStatus }) {
  return (
    <BasePill
      className={VEHICLE_STATUS_COLORS[status] || "bg-slate-100 text-slate-700 border-slate-200"}
      label={humanize(status)}
    />
  );
}

export function WarehouseStatusBadge({ status }: { status: WarehouseStatus }) {
  return (
    <BasePill
      className={WAREHOUSE_STATUS_COLORS[status] || "bg-slate-100 text-slate-700 border-slate-200"}
      label={humanize(status)}
    />
  );
}

export function RouteStatusBadge({ status }: { status: RouteStatus }) {
  return (
    <BasePill
      className={ROUTE_STATUS_COLORS[status] || "bg-slate-100 text-slate-700 border-slate-200"}
      label={humanize(status)}
    />
  );
}

export function MaintenanceStatusBadge({ status }: { status: MaintenanceStatus }) {
  return (
    <BasePill
      className={MAINTENANCE_STATUS_COLORS[status] || "bg-slate-100 text-slate-700 border-slate-200"}
      label={humanize(status)}
    />
  );
}

export function RoleBadge({ role }: { role: Role }) {
  return (
    <BasePill
      className={ROLE_COLORS[role] || "bg-slate-100 text-slate-700 border-slate-200"}
      label={ROLE_LABELS[role] || humanize(role)}
    />
  );
}
