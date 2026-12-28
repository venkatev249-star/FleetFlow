import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/rbac";

export async function PATCH() {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  await prisma.notification.updateMany({
    where: { userId: auth.session.userId, isRead: false },
    data: { isRead: true },
  });

  return NextResponse.json({ message: "All notifications marked as read" });
}
