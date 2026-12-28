import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  hashPassword,
  signSessionToken,
  setSessionCookie,
  SAFE_USER_SELECT,
} from "@/lib/auth";
import { registerSchema } from "@/lib/validators";
import { createNotification, logActivity } from "@/lib/activity";
import { getDefaultRouteForRole } from "@/lib/rbac";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = registerSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid registration details" },
        { status: 400 }
      );
    }

    const { name, email, password, phone, company, role } = parsed.data;

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      return NextResponse.json(
        { error: "An account with this email already exists" },
        { status: 409 }
      );
    }

    const passwordHash = await hashPassword(password);
    const assignedRole = role === "DRIVER" ? "DRIVER" : "CUSTOMER";

    const user = await prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          name,
          email,
          passwordHash,
          phone: phone || null,
          company: company || null,
          role: assignedRole,
          isActive: true,
          lastLoginAt: new Date(),
        },
        select: SAFE_USER_SELECT,
      });

      if (assignedRole === "DRIVER") {
        await tx.driver.create({
          data: {
            userId: created.id,
            licenseNumber: `PENDING-${created.id.slice(-8).toUpperCase()}`,
            licenseClass: "CDL-B",
            licenseExpiry: new Date(Date.now() + 365 * 24 * 3600 * 1000),
            experienceYears: 0,
            availability: "OFFLINE",
          },
        });
      }

      return created;
    });

    const token = await signSessionToken({
      userId: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
    });
    setSessionCookie(token);

    await createNotification({
      userId: user.id,
      title: "Welcome to FleetFlow",
      message: "Your account is active. Explore your dashboard to get started.",
      type: "SUCCESS",
      link: getDefaultRouteForRole(user.role),
    });

    await logActivity({
      userId: user.id,
      action: "REGISTER",
      entity: "User",
      entityId: user.id,
      details: { role: user.role },
    });

    return NextResponse.json(
      { user, redirectTo: getDefaultRouteForRole(user.role) },
      { status: 201 }
    );
  } catch (err) {
    console.error("[Register]", err);
    return NextResponse.json({ error: "Registration failed" }, { status: 500 });
  }
}
