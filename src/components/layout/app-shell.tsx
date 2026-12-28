"use client";
import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { Role } from "@prisma/client";
import {
  LayoutDashboard,
  Package,
  Users,
  Truck,
  Radar,
  Route,
  Warehouse,
  BarChart3,
  Bell,
  ShieldCheck,
  Activity,
  Settings,
  LogOut,
  Menu,
  X,
  ChevronRight,
  Wifi,
  WifiOff,
  CheckCheck,
  Compass,
  ShoppingBag,
} from "lucide-react";
import { toast } from "sonner";
import { cn, getInitials, formatDateTime } from "@/lib/utils";
import { ROLE_LABELS } from "@/lib/constants";
import { useApp } from "@/components/providers/auth-socket-provider";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";

interface NavItem {
  label: string;
  href: string;
  icon: React.ElementType;
  roles: Role[];
}

const NAV_ITEMS: NavItem[] = [
  {
    label: "Dashboard",
    href: "/dashboard",
    icon: LayoutDashboard,
    roles: ["SUPER_ADMIN", "ADMIN", "FLEET_MANAGER"],
  },
  {
    label: "Driver Portal",
    href: "/driver-portal",
    icon: Compass,
    roles: ["DRIVER"],
  },
  {
    label: "Customer Portal",
    href: "/customer-portal",
    icon: ShoppingBag,
    roles: ["CUSTOMER"],
  },
  {
    label: "Shipments",
    href: "/shipments",
    icon: Package,
    roles: ["SUPER_ADMIN", "ADMIN", "FLEET_MANAGER", "DRIVER", "CUSTOMER"],
  },
  {
    label: "Live Tracking",
    href: "/tracking",
    icon: Radar,
    roles: ["SUPER_ADMIN", "ADMIN", "FLEET_MANAGER", "DRIVER", "CUSTOMER"],
  },
  {
    label: "Drivers",
    href: "/drivers",
    icon: Users,
    roles: ["SUPER_ADMIN", "ADMIN", "FLEET_MANAGER"],
  },
  {
    label: "Vehicles & Fleet",
    href: "/vehicles",
    icon: Truck,
    roles: ["SUPER_ADMIN", "ADMIN", "FLEET_MANAGER"],
  },
  {
    label: "Routes",
    href: "/routes",
    icon: Route,
    roles: ["SUPER_ADMIN", "ADMIN", "FLEET_MANAGER", "DRIVER"],
  },
  {
    label: "Warehouses",
    href: "/warehouses",
    icon: Warehouse,
    roles: ["SUPER_ADMIN", "ADMIN", "FLEET_MANAGER"],
  },
  {
    label: "Analytics & Reports",
    href: "/analytics",
    icon: BarChart3,
    roles: ["SUPER_ADMIN", "ADMIN", "FLEET_MANAGER"],
  },
  {
    label: "Users & Roles",
    href: "/users",
    icon: ShieldCheck,
    roles: ["SUPER_ADMIN", "ADMIN"],
  },
  {
    label: "Activity Logs",
    href: "/activity-logs",
    icon: Activity,
    roles: ["SUPER_ADMIN", "ADMIN"],
  },
  {
    label: "Notifications",
    href: "/notifications",
    icon: Bell,
    roles: ["SUPER_ADMIN", "ADMIN", "FLEET_MANAGER", "DRIVER", "CUSTOMER"],
  },
  {
    label: "Settings",
    href: "/settings",
    icon: Settings,
    roles: ["SUPER_ADMIN", "ADMIN", "FLEET_MANAGER", "DRIVER", "CUSTOMER"],
  },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, socketConnected, notifications, unreadCount, markAllNotificationsRead } = useApp();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const visibleNav = NAV_ITEMS.filter((item) => (user ? item.roles.includes(user.role) : false));

  async function handleLogout() {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      toast.success("Signed out safely");
      router.push("/login");
      router.refresh();
    } catch {
      toast.error("Failed to sign out");
    }
  }

  return (
    <div className="flex min-h-screen bg-[#F5F7FB]">
      {/* Mobile backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-[#0A223B]/50 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex w-64 flex-col bg-[#123B63] text-white transition-transform duration-200 lg:static lg:translate-x-0",
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        )}
      >
        <div className="flex h-16 items-center justify-between border-b border-white/10 px-5">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#20B486] text-white shadow-sm">
              <Truck className="h-5 w-5" />
            </div>
            <div>
              <span className="text-lg font-bold tracking-tight">FleetFlow</span>
              <span className="block text-[10px] font-medium uppercase tracking-widest text-blue-200/80">
                Logistics OS
              </span>
            </div>
          </Link>
          <button
            onClick={() => setSidebarOpen(false)}
            className="rounded-md p-1 text-blue-200 hover:bg-white/10 hover:text-white lg:hidden"
            aria-label="Close sidebar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {visibleNav.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setSidebarOpen(false)}
                className={cn(
                  "group flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-all",
                  active
                    ? "bg-[#1769AA] text-white shadow-sm"
                    : "text-blue-100/85 hover:bg-white/10 hover:text-white"
                )}
              >
                <Icon
                  className={cn(
                    "h-4.5 w-4.5 shrink-0",
                    active ? "text-[#20B486]" : "text-blue-200/70 group-hover:text-white"
                  )}
                  size={18}
                />
                <span className="flex-1 truncate">{item.label}</span>
                {item.href === "/notifications" && unreadCount > 0 && (
                  <span className="rounded-full bg-[#20B486] px-2 py-0.5 text-[11px] font-semibold text-white">
                    {unreadCount}
                  </span>
                )}
                {active && <ChevronRight className="h-3.5 w-3.5 text-white/70" />}
              </Link>
            );
          })}
        </nav>

        {user && (
          <div className="border-t border-white/10 p-4">
            <div className="flex items-center gap-3 rounded-lg bg-white/10 p-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#20B486] text-xs font-bold text-white">
                {getInitials(user.name)}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-white">{user.name}</p>
                <p className="truncate text-[11px] text-blue-200/80">{ROLE_LABELS[user.role]}</p>
              </div>
            </div>
          </div>
        )}
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top bar */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-200/80 bg-white/95 px-4 backdrop-blur sm:px-6">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setSidebarOpen(true)}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="hidden items-center gap-2 sm:flex">
              <span
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium",
                  socketConnected
                    ? "border-[#20B486]/30 bg-[#20B486]/10 text-[#147A5A]"
                    : "border-slate-200 bg-slate-50 text-slate-500"
                )}
                title={
                  socketConnected
                    ? "Real-time Socket.IO connected"
                    : "Real-time Socket.IO reconnecting or running without custom WS server"
                }
              >
                {socketConnected ? (
                  <>
                    <Wifi className="h-3.5 w-3.5" />
                    Live Sync
                  </>
                ) : (
                  <>
                    <WifiOff className="h-3.5 w-3.5" />
                    Standard Sync
                  </>
                )}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            {/* Notifications Bell */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" className="relative" aria-label="Notifications">
                  <Bell className="h-5 w-5 text-slate-600" />
                  {unreadCount > 0 && (
                    <span className="absolute right-1.5 top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#20B486] px-1 text-[10px] font-bold text-white">
                      {unreadCount > 9 ? "9+" : unreadCount}
                    </span>
                  )}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-80">
                <div className="flex items-center justify-between px-2.5 py-1.5">
                  <span className="text-sm font-semibold text-[#123B63]">Notifications</span>
                  {unreadCount > 0 && (
                    <button
                      onClick={markAllNotificationsRead}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#1769AA] hover:underline"
                    >
                      <CheckCheck className="h-3.5 w-3.5" />
                      Mark all read
                    </button>
                  )}
                </div>
                <DropdownMenuSeparator />
                <div className="max-h-72 overflow-y-auto">
                  {notifications.length === 0 ? (
                    <p className="px-3 py-6 text-center text-xs text-slate-500">
                      You&apos;re all caught up!
                    </p>
                  ) : (
                    notifications.slice(0, 6).map((n) => (
                      <DropdownMenuItem
                        key={n.id}
                        className={cn(
                          "flex flex-col items-start gap-0.5 py-2.5",
                          !n.isRead && "bg-blue-50/60"
                        )}
                        onClick={() => {
                          if (n.link) router.push(n.link);
                        }}
                      >
                        <div className="flex w-full items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-[#172B4D] truncate">
                            {n.title}
                          </span>
                          {!n.isRead && (
                            <span className="h-2 w-2 shrink-0 rounded-full bg-[#20B486]" />
                          )}
                        </div>
                        <span className="text-xs text-slate-500 line-clamp-2">{n.message}</span>
                        <span className="text-[10px] text-slate-400">
                          {formatDateTime(n.createdAt)}
                        </span>
                      </DropdownMenuItem>
                    ))
                  )}
                </div>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  className="justify-center text-xs font-medium text-[#1769AA]"
                  onClick={() => router.push("/notifications")}
                >
                  View all notifications
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

            {/* User Profile Menu */}
            {user && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button className="flex items-center gap-2.5 rounded-lg border border-slate-200/80 bg-white px-2.5 py-1.5 text-left transition hover:bg-slate-50">
                    <div className="flex h-7 w-7 items-center justify-center rounded-full bg-[#123B63] text-xs font-semibold text-white">
                      {getInitials(user.name)}
                    </div>
                    <div className="hidden md:block">
                      <p className="text-xs font-semibold text-[#172B4D] leading-tight">
                        {user.name}
                      </p>
                      <p className="text-[11px] text-slate-500 leading-tight">
                        {ROLE_LABELS[user.role]}
                      </p>
                    </div>
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                  <DropdownMenuLabel>
                    <p className="text-sm font-semibold text-[#172B4D]">{user.name}</p>
                    <p className="text-xs font-normal text-slate-500 truncate">{user.email}</p>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={() => router.push("/settings")}>
                    <Settings className="h-4 w-4 text-slate-500" />
                    Profile & Security
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => router.push("/notifications")}>
                    <Bell className="h-4 w-4 text-slate-500" />
                    Notifications
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onClick={handleLogout}
                    className="text-red-600 focus:bg-red-50 focus:text-red-700"
                  >
                    <LogOut className="h-4 w-4" />
                    Sign out
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>
        </header>

        {/* Page Body */}
        <main className="flex-1 p-4 sm:p-6 lg:p-7 max-w-[1600px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
