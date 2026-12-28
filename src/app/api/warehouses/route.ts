import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/rbac";
import { createWarehouseSchema } from "@/lib/validators";
import { cacheDelPattern } from "@/lib/redis";
import { logActivity } from "@/lib/activity";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireAuth(["SUPER_ADMIN", "ADMIN", "FLEET_MANAGER"]);
  if (auth.error) return auth.error;

  const warehouses = await prisma.warehouse.findMany({
    include: {
      inventory: {
        orderBy: { quantity: "asc" },
      },
      _count: {
        select: {
          inventory: true,
          incomingShipments: true,
          outgoingShipments: true,
        },
      },
    },
    orderBy: { name: "asc" },
  });

  return NextResponse.json({ warehouses });
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth(["SUPER_ADMIN", "ADMIN", "FLEET_MANAGER"]);
  if (auth.error) return auth.error;

  try {
    const body = await req.json();
    const parsed = createWarehouseSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid warehouse data" },
        { status: 400 }
      );
    }

    const exists = await prisma.warehouse.findUnique({ where: { code: parsed.data.code } });
    if (exists) {
      return NextResponse.json({ error: "Warehouse code already exists" }, { status: 409 });
    }

    const warehouse = await prisma.warehouse.create({ data: parsed.data });
    await cacheDelPattern("dashboard:");
    await cacheDelPattern("analytics:");

    await logActivity({
      userId: auth.session.userId,
      action: "CREATE_WAREHOUSE",
      entity: "Warehouse",
      entityId: warehouse.id,
      details: { code: warehouse.code, name: warehouse.name },
    });

    return NextResponse.json({ warehouse }, { status: 201 });
  } catch (err) {
    console.error("[Create Warehouse]", err);
    return NextResponse.json({ error: "Failed to create warehouse" }, { status: 500 });
  }
}
