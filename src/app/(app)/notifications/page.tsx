"use client";
import React from "react";
import { useRouter } from "next/navigation";
import { Bell, CheckCheck } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { useApp } from "@/components/providers/auth-socket-provider";
import { formatDateTime, cn } from "@/lib/utils";

export default function NotificationsPage() {
  const router = useRouter();
  const { notifications, unreadCount, markAllNotificationsRead, refreshNotifications } = useApp();

  async function markRead(id: string, link?: string | null) {
    await fetch(`/api/notifications/${id}`, { method: "PATCH" });
    refreshNotifications();
    if (link) router.push(link);
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Notifications Center"
        description={`${unreadCount} unread alert${unreadCount === 1 ? "" : "s"}`}
        actions={
          unreadCount > 0 && (
            <Button variant="outline" size="sm" onClick={markAllNotificationsRead}>
              <CheckCheck className="h-4 w-4" />
              Mark all read
            </Button>
          )
        }
      />

      {notifications.length === 0 ? (
        <EmptyState
          icon={Bell}
          title="No notifications yet"
          description="Real-time shipment updates, maintenance reminders, and system alerts appear here."
        />
      ) : (
        <div className="space-y-2.5">
          {notifications.map((n) => (
            <Card
              key={n.id}
              onClick={() => markRead(n.id, n.link)}
              className={cn(
                "cursor-pointer p-4 transition hover:border-[#1769AA]/40",
                !n.isRead && "border-l-4 border-l-[#20B486] bg-blue-50/40"
              )}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-[#123B63]">{n.title}</p>
                  <p className="mt-1 text-xs text-slate-600">{n.message}</p>
                </div>
                <span className="shrink-0 text-[11px] text-slate-400">
                  {formatDateTime(n.createdAt)}
                </span>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
