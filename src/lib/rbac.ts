import { NextResponse } from "next/server";
import type { Role } from "@prisma/client";
import { getSessionFromCookies, type SessionPayload } from "./auth";
import { prisma } from "./prisma";

export interface AuthResult {
  session: SessionPayload;
  error?: undefined;
}

export interface AuthError {
  session?: undefined;
  error: NextResponse;
}

export async function requireAuth(allowedRoles?: Role[]): Promise<AuthResult | AuthError> {
  const session = await getSessionFromCookies();
  if (!session) {
    return {
      error: NextResponse.json(
        { error: "Authentication required" },
        { status: 401 }
      ),
    };
  }

  // Verify user still exists and is active
  const user = await prisma.user.findUnique({
    where: { id: session.userId },
    select: { id: true, role: true, isActive: true, name: true, email: true },
  });

  if (!user || !user.isActive) {
    return {
      error: NextResponse.json(
        { error: "Account is inactive or no longer exists" },
        { status: 401 }
      ),
    };
  }

  const freshSession: SessionPayload = {
    userId: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
  };

  if (allowedRoles && !allowedRoles.includes(freshSession.role)) {
    return {
      error: NextResponse.json(
        { error: "Forbidden: insufficient permissions" },
        { status: 403 }
      ),
    };
  }

  return { session: freshSession };
}

export function isStaff(role: Role): boolean {
  return role === "SUPER_ADMIN" || role === "ADMIN" || role === "FLEET_MANAGER";
}

export function isAdmin(role: Role): boolean {
  return role === "SUPER_ADMIN" || role === "ADMIN";
}

export function getDefaultRouteForRole(role: Role): string {
  switch (role) {
    case "DRIVER":
      return "/driver-portal";
    case "CUSTOMER":
      return "/customer-portal";
    default:
      return "/dashboard";
  }
}
