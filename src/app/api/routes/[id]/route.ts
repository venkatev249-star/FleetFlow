import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/rbac";
import { updateRouteSchema } from "@/lib/validators";
import { logActivity } from "@/lib/activity";

export async function PATCH(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const auth = await requireAuth(["SUPER_ADMIN", "ADMIN", "FLEET_MANAGER"]);
  if (auth.error) return auth.error;

  const body = await req.json();
  const parsed = updateRouteSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid route update" },
      { status: 400 }
    );
  }

  const r = parsed.data;
  const updated = await prisma.route.update({
    where: { id: params.id },
    data: {
      ...r,
      ...(r.status === "ACTIVE" ? { startedAt: new Date() } : {}),
      ...(r.status === "COMPLETED" ? { completedAt: new Date() } : {}),
    },
    include: {
      driver: { select: { id: true, user: { select: { name: true } } } },
      vehicle: { select: { id: true, registrationNumber: true } },
    },
  });

  await logActivity({
    userId: auth.session.userId,
    action: "UPDATE_ROUTE",
    entity: "Route",
    entityId: updated.id,
    details: { code: updated.code, status: updated.status },
  });

  return NextResponse.json({ route: updated });
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  const auth = await requireAuth(["SUPER_ADMIN", "ADMIN", "FLEET_MANAGER"]);
  if (auth.error) return auth.error;

  await prisma.route.delete({ where: { id: params.id } });
  return NextResponse.json({ message: "Route deleted" });
}
