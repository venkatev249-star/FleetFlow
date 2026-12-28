"use client";
import React, { useEffect, useState, useCallback } from "react";
import { Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import type { Role } from "@prisma/client";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/native-select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { PageHeader } from "@/components/shared/page-header";
import { RoleBadge } from "@/components/shared/status-badge";
import { formatDateTime } from "@/lib/utils";
import { useApp } from "@/components/providers/auth-socket-provider";

interface UserRow {
  id: string;
  name: string;
  email: string;
  company: string | null;
  role: Role;
  isActive: boolean;
  lastLoginAt: string | null;
  createdAt: string;
}

export default function UsersPage() {
  const { user: currentUser } = useApp();
  const [users, setUsers] = useState<UserRow[]>([]);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("ALL");

  const load = useCallback(async () => {
    const qs = new URLSearchParams({
      ...(search ? { search } : {}),
      ...(roleFilter !== "ALL" ? { role: roleFilter } : {}),
    });
    const res = await fetch(`/api/users?${qs.toString()}`, { cache: "no-store" });
    if (res.ok) setUsers((await res.json()).users || []);
  }, [search, roleFilter]);

  useEffect(() => {
    load();
  }, [load]);

  async function updateUser(id: string, patch: Partial<Pick<UserRow, "role" | "isActive">>) {
    const res = await fetch(`/api/users/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    const data = await res.json();
    if (!res.ok) {
      toast.error(data.error || "Update failed");
      return;
    }
    toast.success("User updated");
    load();
  }

  async function deleteUser(id: string) {
    const res = await fetch(`/api/users/${id}`, { method: "DELETE" });
    const data = await res.json();
    if (!res.ok) {
      toast.error(data.error || "Delete failed");
      return;
    }
    toast.success("User deleted");
    load();
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Users & Role Access Control"
        description="Manage platform accounts, roles, and active status."
      />

      <Card className="p-4">
        <div className="grid gap-3 md:grid-cols-12">
          <div className="relative md:col-span-8">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              placeholder="Search name, email, or company..."
              className="pl-9"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div className="md:col-span-4">
            <NativeSelect value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)}>
              <option value="ALL">All Roles</option>
              <option value="SUPER_ADMIN">Super Admin</option>
              <option value="ADMIN">Administrator</option>
              <option value="FLEET_MANAGER">Fleet Manager</option>
              <option value="DRIVER">Driver</option>
              <option value="CUSTOMER">Customer</option>
            </NativeSelect>
          </div>
        </div>
      </Card>

      <Card className="overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>User</TableHead>
              <TableHead>Role</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Last Login</TableHead>
              <TableHead className="text-right">Controls</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {users.map((u) => (
              <TableRow key={u.id}>
                <TableCell>
                  <p className="font-semibold text-[#123B63]">{u.name}</p>
                  <p className="text-xs text-slate-500">{u.email}</p>
                </TableCell>
                <TableCell>
                  <RoleBadge role={u.role} />
                </TableCell>
                <TableCell>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                      u.isActive
                        ? "bg-[#20B486]/15 text-[#147A5A]"
                        : "bg-rose-50 text-rose-700"
                    }`}
                  >
                    {u.isActive ? "Active" : "Suspended"}
                  </span>
                </TableCell>
                <TableCell className="text-xs text-slate-500">
                  {formatDateTime(u.lastLoginAt)}
                </TableCell>
                <TableCell className="text-right">
                  <div className="flex items-center justify-end gap-2">
                    <NativeSelect
                      className="h-8 w-36 text-xs"
                      value={u.role}
                      disabled={u.id === currentUser?.id}
                      onChange={(e) => updateUser(u.id, { role: e.target.value as Role })}
                    >
                      {currentUser?.role === "SUPER_ADMIN" && (
                        <option value="SUPER_ADMIN">Super Admin</option>
                      )}
                      <option value="ADMIN">Admin</option>
                      <option value="FLEET_MANAGER">Fleet Manager</option>
                      <option value="DRIVER">Driver</option>
                      <option value="CUSTOMER">Customer</option>
                    </NativeSelect>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={u.id === currentUser?.id}
                      onClick={() => updateUser(u.id, { isActive: !u.isActive })}
                    >
                      {u.isActive ? "Suspend" : "Activate"}
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      disabled={u.id === currentUser?.id}
                      onClick={() => deleteUser(u.id)}
                    >
                      <Trash2 className="h-4 w-4 text-rose-500" />
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
    </div>
  );
}
