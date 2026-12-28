import { NextResponse } from "next/server";
import { clearSessionCookie, getSessionFromCookies } from "@/lib/auth";
import { logActivity } from "@/lib/activity";

export async function POST() {
  const session = await getSessionFromCookies();
  if (session) {
    await logActivity({
      userId: session.userId,
      action: "LOGOUT",
      entity: "User",
      entityId: session.userId,
    });
  }
  clearSessionCookie();
  return NextResponse.json({ message: "Logged out successfully" });
}
