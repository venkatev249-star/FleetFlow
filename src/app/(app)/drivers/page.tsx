"use client";
import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { Plus, Search, Users, Star, AlertTriangle, Trash2, Pencil, Eye } from "lucide-react";
import { toast } from "sonner";
import type { DriverAvailability } from "@prisma/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Card } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { DriverStatusBadge } from "@/components/shared/status-badge";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDate } from "@/lib/utils";
import { useApp } from "@/components/providers/auth-socket-provider";

interface DriverItem {
  id: string;
  licenseNumber: string;
  licenseClass: string;
  licenseExpiry: string;
  experienceYears: number;
  availability: DriverAvailability;
  rating: number;
  totalDeliveries: number;
  onTimeDeliveries: number;
  address: string | null;
  emergencyContact: string | null;
  assignedVehicleId: string | null;
  user: { id: string; name: string; email: string; phone: string | null; role?: string; isActive: boolean };
  assignedVehicle: { id: string; registrationNumber: string; make: string; model: string } | null;
}

interface VehicleOpt {
  id: string;
  registrationNumber: string;
  make: string;
  model: string;
}

const emptyForm = {
  name: "",
  email: "",
  phone: "",
  password: "Password@123",
  licenseNumber: "",
  licenseClass: "CDL-A",
  licenseExpiry: new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10),
  experienceYears: "3",
  availability: "AVAILABLE" as DriverAvailability,
  address: "",
  emergencyContact: "",
  assignedVehicleId: "",
};

export default function DriversPage() {
  const { socket } = useApp();
  const [drivers, setDrivers] = useState<DriverItem[]>([]);
  const [vehicles, setVehicles] = useState<VehicleOpt[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [availFilter, setAvailFilter] = useState("ALL");

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<DriverItem | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<DriverItem | null>(null);

  const loadDrivers = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        includeAllRoles: "true",
        ...(search ? { search } : {}),
        ...(availFilter !== "ALL" ? { availability: availFilter } : {}),
      });
      const res = await fetch(`/api/drivers?${qs.toString()}`, { cache: "no-store" });
      if (!res.ok) throw new Error();
      const data = await res.json();
      setDrivers(data.drivers || []);
    } catch {
      toast.error("Failed to load drivers");
    } finally {
      setLoading(false);
    }
  }, [search, availFilter]);

  useEffect(() => {
    loadDrivers();
  }, [loadDrivers]);

  useEffect(() => {
    if (!socket) return;
    const onSync = () => loadDrivers();
    socket.on("driver:availability", onSync);
    socket.on("shipment:created", onSync);
    socket.on("shipment:updated", onSync);
    return () => {
      socket.off("driver:availability", onSync);
      socket.off("shipment:created", onSync);
      socket.off("shipment:updated", onSync);
    };
  }, [socket, loadDrivers]);

  useEffect(() => {
    fetch("/api/vehicles")
      .then((r) => (r.ok ? r.json() : { vehicles: [] }))
      .then((d) => setVehicles(d.vehicles || []));
  }, []);

  function openCreate() {
    setEditing(null);
    setForm(emptyForm);
    setFormOpen(true);
  }

  function openEdit(d: DriverItem) {
    setEditing(d);
    setForm({
      name: d.user.name,
      email: d.user.email,
      phone: d.user.phone || "",
      password: "",
      licenseNumber: d.licenseNumber,
      licenseClass: d.licenseClass,
      licenseExpiry: d.licenseExpiry.slice(0, 10),
      experienceYears: String(d.experienceYears),
      availability: d.availability,
      address: d.address || "",
      emergencyContact: d.emergencyContact || "",
      assignedVehicleId: d.assignedVehicleId || "",
    });
    setFormOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...form,
        experienceYears: Number(form.experienceYears),
        assignedVehicleId: form.assignedVehicleId || null,
      };
      const url = editing ? `/api/drivers/${editing.id}` : "/api/drivers";
      const method = editing ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Unable to save driver");
        return;
      }
      toast.success(editing ? "Driver updated" : "Driver added");
      setFormOpen(false);
      loadDrivers();
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    const res = await fetch(`/api/drivers/${deleteTarget.id}`, { method: "DELETE" });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      toast.error(data.error || "Failed to remove driver");
      return;
    }
    toast.success("Driver profile removed");
    setDeleteTarget(null);
    loadDrivers();
  }

  const expiringSoon = (dateStr: string) =>
    new Date(dateStr).getTime() - Date.now() < 45 * 86400000;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Driver Management"
        description="Manage driver profiles, licenses, vehicle assignments, availability, and performance."
        actions={
          <Button onClick={openCreate} variant="accent">
            <Plus className="h-4 w-4" />
            Add Driver
          </Button>
        }
      />

      <Card className="p-4">
        <div className="grid gap-3 md:grid-cols-12">
          <div className="relative md:col-span-8">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              placeholder="Search driver name, email, or license number..."
              className="pl-9"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div className="md:col-span-4">
            <NativeSelect value={availFilter} onChange={(e) => setAvailFilter(e.target.value)}>
              <option value="ALL">All Availability</option>
              <option value="AVAILABLE">Available</option>
              <option value="ON_DUTY">On Duty</option>
              <option value="ON_LEAVE">On Leave</option>
              <option value="OFFLINE">Offline</option>
            </NativeSelect>
          </div>
        </div>
      </Card>

      {loading ? (
        <Skeleton className="h-64 rounded-xl" />
      ) : drivers.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No drivers found"
          description="Add drivers to start assigning shipments and tracking fleet performance."
          action={
            <Button onClick={openCreate} variant="secondary">
              <Plus className="h-4 w-4" />
              Add First Driver
            </Button>
          }
        />
      ) : (
        <Card className="overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Driver</TableHead>
                <TableHead>License</TableHead>
                <TableHead>Assigned Vehicle</TableHead>
                <TableHead>Availability</TableHead>
                <TableHead>Performance</TableHead>
                <TableHead>Rating</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {drivers.map((d) => {
                const onTimePct =
                  d.totalDeliveries > 0
                    ? Math.round((d.onTimeDeliveries / d.totalDeliveries) * 100)
                    : 100;
                return (
                  <TableRow key={d.id}>
                    <TableCell>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Link href={`/drivers/${d.id}`} className="font-semibold text-[#123B63] hover:underline">
                          {d.user.name}
                        </Link>
                        {!d.user.isActive && (
                          <span className="rounded bg-rose-50 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700 border border-rose-200">
                            Inactive
                          </span>
                        )}
                        {d.user.role && d.user.role !== "DRIVER" && (
                          <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 border border-amber-200">
                            Role: {d.user.role}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500">{d.user.email}</p>
                      {d.user.phone && <p className="text-[11px] text-slate-400">{d.user.phone}</p>}
                    </TableCell>
                    <TableCell>
                      <p className="font-mono text-xs font-semibold">{d.licenseNumber}</p>
                      <p className="flex items-center gap-1 text-[11px] text-slate-500">
                        {d.licenseClass} · Exp {formatDate(d.licenseExpiry)}
                        {expiringSoon(d.licenseExpiry) && (
                          <AlertTriangle className="h-3.5 w-3.5 text-amber-500" aria-label="Expiring soon" />
                        )}
                      </p>
                    </TableCell>
                    <TableCell className="text-xs">
                      {d.assignedVehicle ? (
                        <div>
                          <p className="font-semibold text-[#172B4D]">
                            {d.assignedVehicle.registrationNumber}
                          </p>
                          <p className="text-slate-400">
                            {d.assignedVehicle.make} {d.assignedVehicle.model}
                          </p>
                        </div>
                      ) : (
                        <span className="text-slate-400">Unassigned</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <DriverStatusBadge status={d.availability} />
                    </TableCell>
                    <TableCell className="text-xs">
                      <p className="font-semibold text-[#172B4D]">{d.totalDeliveries} deliveries</p>
                      <p className="text-[#147A5A]">{onTimePct}% on-time</p>
                    </TableCell>
                    <TableCell>
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-600">
                        <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                        {d.rating.toFixed(1)}
                      </span>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Button asChild variant="ghost" size="icon" title="Driver profile">
                          <Link href={`/drivers/${d.id}`}>
                            <Eye className="h-4 w-4 text-slate-600" />
                          </Link>
                        </Button>
                        <Button variant="ghost" size="icon" title="Edit" onClick={() => openEdit(d)}>
                          <Pencil className="h-4 w-4 text-slate-600" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          title="Delete"
                          onClick={() => setDeleteTarget(d)}
                        >
                          <Trash2 className="h-4 w-4 text-rose-500" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </Card>
      )}

      {/* Add/Edit Dialog */}
      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit Driver Profile" : "Add New Driver"}</DialogTitle>
            <DialogDescription>
              {editing
                ? "Update driver contact, license, availability, and vehicle assignment."
                : "Creates a Driver user account with role-based access to the Driver Portal."}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSave} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label>Full Name</Label>
                <Input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label>Email</Label>
                <Input
                  type="email"
                  required
                  disabled={Boolean(editing)}
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label>Phone</Label>
                <Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
              </div>
              {!editing && (
                <div className="space-y-1">
                  <Label>Initial Password</Label>
                  <Input
                    type="password"
                    minLength={8}
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                  />
                </div>
              )}
              {editing && (
                <div className="space-y-1">
                  <Label>Availability</Label>
                  <NativeSelect
                    value={form.availability}
                    onChange={(e) => setForm({ ...form, availability: e.target.value as DriverAvailability })}
                  >
                    <option value="AVAILABLE">Available</option>
                    <option value="ON_DUTY">On Duty</option>
                    <option value="ON_LEAVE">On Leave</option>
                    <option value="OFFLINE">Offline</option>
                  </NativeSelect>
                </div>
              )}
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <Label>License Number</Label>
                <Input
                  required
                  value={form.licenseNumber}
                  onChange={(e) => setForm({ ...form, licenseNumber: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label>Class</Label>
                <Input value={form.licenseClass} onChange={(e) => setForm({ ...form, licenseClass: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label>License Expiry</Label>
                <Input
                  type="date"
                  required
                  value={form.licenseExpiry}
                  onChange={(e) => setForm({ ...form, licenseExpiry: e.target.value })}
                />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label>Experience (Years)</Label>
                <Input
                  type="number"
                  min={0}
                  value={form.experienceYears}
                  onChange={(e) => setForm({ ...form, experienceYears: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label>Assigned Vehicle</Label>
                <NativeSelect
                  value={form.assignedVehicleId}
                  onChange={(e) => setForm({ ...form, assignedVehicleId: e.target.value })}
                >
                  <option value="">None</option>
                  {vehicles.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.registrationNumber} — {v.make} {v.model}
                    </option>
                  ))}
                </NativeSelect>
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setFormOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving} variant="accent">
                {saving ? "Saving..." : editing ? "Update Driver" : "Create Driver"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={Boolean(deleteTarget)} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete driver {deleteTarget?.user.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              Their driver profile will be removed. Shipments assigned to them will become unassigned.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
