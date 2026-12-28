"use client";
import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from "react";
import { io, type Socket } from "socket.io-client";
import type { Role } from "@prisma/client";
import { toast } from "sonner";

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  phone?: string | null;
  company?: string | null;
  address?: string | null;
  role: Role;
  isActive: boolean;
  lastLoginAt?: string | null;
  driverProfile?: {
    id: string;
    licenseNumber: string;
    licenseClass: string;
    licenseExpiry: string;
    availability: string;
    rating: number;
    totalDeliveries: number;
    onTimeDeliveries: number;
    assignedVehicle?: {
      id: string;
      registrationNumber: string;
      make: string;
      model: string;
      vehicleType: string;
    } | null;
  } | null;
}

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  type: "INFO" | "SUCCESS" | "WARNING" | "ALERT";
  link?: string | null;
  isRead: boolean;
  createdAt: string;
}

interface AppContextValue {
  user: AuthUser | null;
  loading: boolean;
  refreshUser: () => Promise<void>;
  socket: Socket | null;
  socketConnected: boolean;
  notifications: NotificationItem[];
  unreadCount: number;
  refreshNotifications: () => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | undefined>(undefined);

export function AppProvider({
  initialUser,
  children,
}: {
  initialUser: AuthUser | null;
  children: React.ReactNode;
}) {
  const [user, setUser] = useState<AuthUser | null>(initialUser);
  const [loading, setLoading] = useState(!initialUser);
  const [socket, setSocket] = useState<Socket | null>(null);
  const [socketConnected, setSocketConnected] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const socketRef = useRef<Socket | null>(null);

  const refreshUser = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/me", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setUser(data.user);
      } else {
        setUser(null);
      }
    } catch {
      // Keep current state
    } finally {
      setLoading(false);
    }
  }, []);

  const refreshNotifications = useCallback(async () => {
    try {
      const res = await fetch("/api/notifications", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setNotifications(data.notifications || []);
        setUnreadCount(data.unreadCount || 0);
      }
    } catch {
      // Ignore transient network errors
    }
  }, []);

  const markAllNotificationsRead = useCallback(async () => {
    try {
      const res = await fetch("/api/notifications/read-all", { method: "PATCH" });
      if (res.ok) {
        setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
        setUnreadCount(0);
      }
    } catch {
      toast.error("Failed to update notifications");
    }
  }, []);

  useEffect(() => {
    if (!initialUser) {
      refreshUser();
    }
    refreshNotifications();
  }, [initialUser, refreshUser, refreshNotifications]);

  useEffect(() => {
    if (!user) return;
    const sock = io({
      path: "/socket.io",
      withCredentials: true,
      reconnectionAttempts: 5,
      reconnectionDelay: 2000,
      transports: ["websocket", "polling"],
    });
    socketRef.current = sock;
    setSocket(sock);

    sock.on("connect", () => setSocketConnected(true));
    sock.on("disconnect", () => setSocketConnected(false));
    sock.on("connect_error", () => setSocketConnected(false));

    sock.on("notification:new", (notif: NotificationItem) => {
      setNotifications((prev) => [notif, ...prev].slice(0, 40));
      setUnreadCount((c) => c + 1);
      toast(notif.title, { description: notif.message });
    });

    return () => {
      sock.disconnect();
      socketRef.current = null;
      setSocket(null);
      setSocketConnected(false);
    };
  }, [user]);

  return (
    <AppContext.Provider
      value={{
        user,
        loading,
        refreshUser,
        socket,
        socketConnected,
        notifications,
        unreadCount,
        refreshNotifications,
        markAllNotificationsRead,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside AppProvider");
  return ctx;
}
