import type { NotificationType, Prisma } from "@prisma/client";
import { prisma } from "./prisma";
import { emitUserNotification } from "./socket";

export async function logActivity(params: {
  userId?: string | null;
  action: string;
  entity: string;
  entityId?: string | null;
  details?: Record<string, unknown>;
  ipAddress?: string | null;
}) {
  try {
    await prisma.activityLog.create({
      data: {
        userId: params.userId ?? null,
        action: params.action,
        entity: params.entity,
        entityId: params.entityId ?? null,
        details: params.details as Prisma.InputJsonValue | undefined,
        ipAddress: params.ipAddress ?? null,
      },
    });
  } catch {
    // Non-blocking audit log write
  }
}

export async function createNotification(params: {
  userId: string;
  title: string;
  message: string;
  type?: NotificationType;
  link?: string;
}) {
  try {
    const notification = await prisma.notification.create({
      data: {
        userId: params.userId,
        title: params.title,
        message: params.message,
        type: params.type ?? "INFO",
        link: params.link,
      },
    });
    emitUserNotification(params.userId, notification);
    return notification;
  } catch {
    return null;
  }
}

export async function notifyStaff(params: {
  title: string;
  message: string;
  type?: NotificationType;
  link?: string;
}) {
  try {
    const staff = await prisma.user.findMany({
      where: {
        role: { in: ["SUPER_ADMIN", "ADMIN", "FLEET_MANAGER"] },
        isActive: true,
      },
      select: { id: true },
    });
    await Promise.all(
      staff.map((u) =>
        createNotification({
          userId: u.id,
          title: params.title,
          message: params.message,
          type: params.type,
          link: params.link,
        })
      )
    );
  } catch {
    // Non-blocking
  }
}
