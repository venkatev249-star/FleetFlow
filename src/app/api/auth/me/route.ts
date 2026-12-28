import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { SAFE_USER_SELECT, signSessionToken, setSessionCookie } from "@/lib/auth";
import { requireAuth } from "@/lib/rbac";
import { profileUpdateSchema } from "@/lib/validators";
import { logActivity } from "@/lib/activity";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const user = await prisma.user.findUnique({
    where: { id: auth.session.userId },
    select: {
      ...SAFE_USER_SELECT,
      driverProfile: {
        select: {
          id: true,
          licenseNumber: true,
          licenseClass: true,
          licenseExpiry: true,
          availability: true,
          rating: true,
          totalDeliveries: true,
          onTimeDeliveries: true,
          assignedVehicle: {
            select: { id: true, registrationNumber: true, make: true, model: true, vehicleType: true },
          },
        },
      },
    },
  });

  if (!user) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  return NextResponse.json({ user });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  try {
    const body = await req.json();
    const parsed = profileUpdateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid profile data" },
        { status: 400 }
      );
    }

    const updated = await prisma.user.update({
      where: { id: auth.session.userId },
      data: parsed.data,
      select: SAFE_USER_SELECT,
    });

    // Refresh cookie with updated name
    const token = await signSessionToken({
      userId: updated.id,
      email: updated.email,
      name: updated.name,
      role: updated.role,
    });
    setSessionCookie(token);

    await logActivity({
      userId: updated.id,
      action: "UPDATE_PROFILE",
      entity: "User",
      entityId: updated.id,
    });

    return NextResponse.json({ user: updated });
  } catch (err) {
    console.error("[Profile Update]", err);
    return NextResponse.json({ error: "Failed to update profile" }, { status: 500 });
  }
}
