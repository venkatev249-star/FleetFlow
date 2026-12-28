import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/rbac";
import { updateWarehouseSchema } from "@/lib/validators";
import { cacheDelPattern } from "@/lib/redis";

export async function PATCH(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const auth = await requireAuth(["SUPER_ADMIN", "ADMIN", "FLEET_MANAGER"]);
  if (auth.error) return auth.error;

  const body = await req.json();
  const parsed = updateWarehouseSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid warehouse update" },
      { status: 400 }
    );
  }

  const warehouse = await prisma.warehouse.update({
    where: { id: params.id },
    data: parsed.data,
  });
  await cacheDelPattern("dashboard:");
  await cacheDelPattern("analytics:");
  return NextResponse.json({ warehouse });
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  const auth = await requireAuth(["SUPER_ADMIN", "ADMIN", "FLEET_MANAGER"]);
  if (auth.error) return auth.error;

  await prisma.warehouse.delete({ where: { id: params.id } });
  await cacheDelPattern("dashboard:");
  await cacheDelPattern("analytics:");
  return NextResponse.json({ message: "Warehouse deleted" });
}
