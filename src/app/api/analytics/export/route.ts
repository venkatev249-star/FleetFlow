import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/rbac";
import { csvEscape } from "@/lib/utils";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const auth = await requireAuth(["SUPER_ADMIN", "ADMIN", "FLEET_MANAGER"]);
  if (auth.error) return auth.error;

  const { searchParams } = new URL(req.url);
  const type = searchParams.get("type") || "shipments";

  if (type === "drivers") {
    const drivers = await prisma.driver.findMany({
      include: { user: { select: { name: true, email: true, phone: true } }, assignedVehicle: { select: { registrationNumber: true } } },
    });
    const header = ["Name", "Email", "License", "Class", "Availability", "Rating", "Total Deliveries", "On-Time Deliveries", "Vehicle"].join(",");
    const rows = drivers.map((d) =>
      [
        csvEscape(d.user.name),
        csvEscape(d.user.email),
        csvEscape(d.licenseNumber),
        csvEscape(d.licenseClass),
        csvEscape(d.availability),
        csvEscape(d.rating),
        csvEscape(d.totalDeliveries),
        csvEscape(d.onTimeDeliveries),
        csvEscape(d.assignedVehicle?.registrationNumber || "Unassigned"),
      ].join(",")
    );
    return new NextResponse([header, ...rows].join("\n"), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="fleetflow-drivers-report.csv"`,
      },
    });
  }

  const shipments = await prisma.shipment.findMany({
    include: {
      customer: { select: { name: true, email: true } },
      driver: { select: { user: { select: { name: true } } } },
      vehicle: { select: { registrationNumber: true } },
    },
    orderBy: { createdAt: "desc" },
  });

  const header = [
    "Tracking Code",
    "Customer",
    "Status",
    "Priority",
    "Pickup City",
    "Delivery City",
    "Weight (kg)",
    "Price (USD)",
    "Driver",
    "Vehicle",
    "Estimated Delivery",
    "Actual Delivery",
    "Created At",
  ].join(",");

  const rows = shipments.map((s) =>
    [
      csvEscape(s.trackingCode),
      csvEscape(s.customer.name),
      csvEscape(s.status),
      csvEscape(s.priority),
      csvEscape(s.pickupCity),
      csvEscape(s.deliveryCity),
      csvEscape(s.weightKg),
      csvEscape(s.priceUsd),
      csvEscape(s.driver?.user?.name || "Unassigned"),
      csvEscape(s.vehicle?.registrationNumber || "Unassigned"),
      csvEscape(s.estimatedDelivery.toISOString()),
      csvEscape(s.actualDelivery ? s.actualDelivery.toISOString() : ""),
      csvEscape(s.createdAt.toISOString()),
    ].join(",")
  );

  return new NextResponse([header, ...rows].join("\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="fleetflow-shipments-report.csv"`,
    },
  });
}
