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

export const ROLE_LABELS: Record<Role, string> = {
  SUPER_ADMIN: "Super Admin",
  ADMIN: "Administrator",
  FLEET_MANAGER: "Fleet Manager",
  DRIVER: "Driver",
  CUSTOMER: "Customer",
};

export const ROLE_COLORS: Record<Role, string> = {
  SUPER_ADMIN: "bg-purple-100 text-purple-800 border-purple-200",
  ADMIN: "bg-[#123B63]/10 text-[#123B63] border-[#123B63]/20",
  FLEET_MANAGER: "bg-[#1769AA]/10 text-[#1769AA] border-[#1769AA]/20",
  DRIVER: "bg-[#20B486]/15 text-[#147A5A] border-[#20B486]/30",
  CUSTOMER: "bg-slate-100 text-slate-700 border-slate-200",
};

export const SHIPMENT_STATUS_LABELS: Record<ShipmentStatus, string> = {
  PENDING: "Pending",
  ASSIGNED: "Assigned",
  PICKED_UP: "Picked Up",
  IN_TRANSIT: "In Transit",
  OUT_FOR_DELIVERY: "Out for Delivery",
  DELIVERED: "Delivered",
  CANCELLED: "Cancelled",
};

export const SHIPMENT_STATUS_COLORS: Record<ShipmentStatus, string> = {
  PENDING: "bg-amber-50 text-amber-700 border-amber-200",
  ASSIGNED: "bg-sky-50 text-sky-700 border-sky-200",
  PICKED_UP: "bg-indigo-50 text-indigo-700 border-indigo-200",
  IN_TRANSIT: "bg-[#1769AA]/10 text-[#1769AA] border-[#1769AA]/25",
  OUT_FOR_DELIVERY: "bg-violet-50 text-violet-700 border-violet-200",
  DELIVERED: "bg-[#20B486]/15 text-[#147A5A] border-[#20B486]/30",
  CANCELLED: "bg-rose-50 text-rose-700 border-rose-200",
};

export const SHIPMENT_PRIORITY_COLORS: Record<ShipmentPriority, string> = {
  LOW: "bg-slate-100 text-slate-600 border-slate-200",
  MEDIUM: "bg-blue-50 text-blue-700 border-blue-200",
  HIGH: "bg-orange-50 text-orange-700 border-orange-200",
  URGENT: "bg-red-50 text-red-700 border-red-200",
};

export const DRIVER_AVAILABILITY_COLORS: Record<DriverAvailability, string> = {
  AVAILABLE: "bg-[#20B486]/15 text-[#147A5A] border-[#20B486]/30",
  ON_DUTY: "bg-[#1769AA]/10 text-[#1769AA] border-[#1769AA]/25",
  ON_LEAVE: "bg-amber-50 text-amber-700 border-amber-200",
  OFFLINE: "bg-slate-100 text-slate-600 border-slate-200",
};

export const VEHICLE_STATUS_COLORS: Record<VehicleStatus, string> = {
  AVAILABLE: "bg-[#20B486]/15 text-[#147A5A] border-[#20B486]/30",
  IN_USE: "bg-[#1769AA]/10 text-[#1769AA] border-[#1769AA]/25",
  MAINTENANCE: "bg-amber-50 text-amber-700 border-amber-200",
  RETIRED: "bg-slate-100 text-slate-600 border-slate-200",
};

export const WAREHOUSE_STATUS_COLORS: Record<WarehouseStatus, string> = {
  OPERATIONAL: "bg-[#20B486]/15 text-[#147A5A] border-[#20B486]/30",
  FULL: "bg-amber-50 text-amber-700 border-amber-200",
  MAINTENANCE: "bg-orange-50 text-orange-700 border-orange-200",
  CLOSED: "bg-rose-50 text-rose-700 border-rose-200",
};

export const ROUTE_STATUS_COLORS: Record<RouteStatus, string> = {
  PLANNED: "bg-slate-100 text-slate-700 border-slate-200",
  ACTIVE: "bg-[#1769AA]/10 text-[#1769AA] border-[#1769AA]/25",
  COMPLETED: "bg-[#20B486]/15 text-[#147A5A] border-[#20B486]/30",
  DELAYED: "bg-amber-50 text-amber-700 border-amber-200",
  CANCELLED: "bg-rose-50 text-rose-700 border-rose-200",
};

export const MAINTENANCE_STATUS_COLORS: Record<MaintenanceStatus, string> = {
  SCHEDULED: "bg-sky-50 text-sky-700 border-sky-200",
  IN_PROGRESS: "bg-amber-50 text-amber-700 border-amber-200",
  COMPLETED: "bg-[#20B486]/15 text-[#147A5A] border-[#20B486]/30",
  CANCELLED: "bg-rose-50 text-rose-700 border-rose-200",
};

export const SHIPMENT_STATUS_FLOW: ShipmentStatus[] = [
  "PENDING",
  "ASSIGNED",
  "PICKED_UP",
  "IN_TRANSIT",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
];

export const STAFF_ROLES: Role[] = ["SUPER_ADMIN", "ADMIN", "FLEET_MANAGER"];
export const ADMIN_ROLES: Role[] = ["SUPER_ADMIN", "ADMIN"];
