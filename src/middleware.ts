import { NextRequest, NextResponse } from "next/server";
import { jwtVerify } from "jose";

const SESSION_COOKIE_NAME = process.env.SESSION_COOKIE_NAME || "fleetflow_session";

function getSecretKey(): Uint8Array {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 16) {
    return new TextEncoder().encode("fleetflow-dev-only-insecure-secret-key-change-me");
  }
  return new TextEncoder().encode(secret);
}

const PROTECTED_PREFIXES = [
  "/dashboard",
  "/shipments",
  "/drivers",
  "/vehicles",
  "/tracking",
  "/routes",
  "/warehouses",
  "/analytics",
  "/driver-portal",
  "/customer-portal",
  "/notifications",
  "/users",
  "/activity-logs",
  "/settings",
];

const AUTH_PAGES = ["/login", "/register", "/forgot-password", "/reset-password"];

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const isProtected = PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
  const isAuthPage = AUTH_PAGES.some((page) => pathname === page);

  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  let validRole: string | null = null;

  if (token) {
    try {
      const { payload } = await jwtVerify(token, getSecretKey(), {
        algorithms: ["HS256"],
      });
      if (payload.userId && payload.role) {
        validRole = String(payload.role);
      }
    } catch {
      validRole = null;
    }
  }

  if (isProtected && !validRole) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("redirect", pathname);
    const response = NextResponse.redirect(loginUrl);
    if (token) {
      response.cookies.set(SESSION_COOKIE_NAME, "", { maxAge: 0, path: "/" });
    }
    return response;
  }

  if (isAuthPage && validRole) {
    // Break redirect loops when a session JWT is valid but the user record is inactive/missing.
    if (pathname === "/login" && request.nextUrl.searchParams.get("expired") === "1") {
      const response = NextResponse.next();
      response.cookies.set(SESSION_COOKIE_NAME, "", { maxAge: 0, path: "/" });
      return response;
    }
    const target =
      validRole === "DRIVER"
        ? "/driver-portal"
        : validRole === "CUSTOMER"
          ? "/customer-portal"
          : "/dashboard";
    return NextResponse.redirect(new URL(target, request.url));
  }

  // Soft role routing guards for page navigation (API routes enforce strict RBAC too)
  if (validRole && isProtected) {
    if (validRole === "CUSTOMER") {
      const staffOnly = [
        "/dashboard",
        "/drivers",
        "/vehicles",
        "/routes",
        "/warehouses",
        "/analytics",
        "/users",
        "/activity-logs",
        "/driver-portal",
      ];
      if (staffOnly.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
        return NextResponse.redirect(new URL("/customer-portal", request.url));
      }
    }
    if (validRole === "DRIVER") {
      const nonDriverPages = [
        "/dashboard",
        "/drivers",
        "/vehicles",
        "/warehouses",
        "/analytics",
        "/users",
        "/activity-logs",
        "/customer-portal",
      ];
      if (nonDriverPages.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
        return NextResponse.redirect(new URL("/driver-portal", request.url));
      }
    }
    if (
      validRole === "FLEET_MANAGER" &&
      (pathname.startsWith("/users") || pathname.startsWith("/activity-logs"))
    ) {
      return NextResponse.redirect(new URL("/dashboard", request.url));
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/dashboard/:path*",
    "/shipments/:path*",
    "/drivers/:path*",
    "/vehicles/:path*",
    "/tracking/:path*",
    "/routes/:path*",
    "/warehouses/:path*",
    "/analytics/:path*",
    "/driver-portal/:path*",
    "/customer-portal/:path*",
    "/notifications/:path*",
    "/users/:path*",
    "/activity-logs/:path*",
    "/settings/:path*",
    "/login",
    "/register",
    "/forgot-password",
    "/reset-password",
  ],
};
