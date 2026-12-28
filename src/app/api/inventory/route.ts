import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/rbac";
import { createInventorySchema } from "@/lib/validators";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const auth = await requireAuth(["SUPER_ADMIN", "ADMIN", "FLEET_MANAGER"]);
  if (auth.error) return auth.error;

  const { searchParams } = new URL(req.url);
  const warehouseId = searchParams.get("warehouseId");

  const items = await prisma.inventory.findMany({
    where: warehouseId ? { warehouseId } : undefined,
    include: { warehouse: { select: { id: true, code: true, name: true, city: true } } },
    orderBy: { updatedAt: "desc" },
  });

  return NextResponse.json({ items });
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth(["SUPER_ADMIN", "ADMIN", "FLEET_MANAGER"]);
  if (auth.error) return auth.error;

  const body = await req.json();
  const parsed = createInventorySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid inventory item" },
      { status: 400 }
    );
  }

  const exists = await prisma.inventory.findUnique({ where: { sku: parsed.data.sku } });
  if (exists) {
    return NextResponse.json({ error: "SKU already exists" }, { status: 409 });
  }

  const item = await prisma.inventory.create({
    data: parsed.data,
    include: { warehouse: { select: { id: true, code: true, name: true } } },
  });
  return NextResponse.json({ item }, { status: 201 });
}
