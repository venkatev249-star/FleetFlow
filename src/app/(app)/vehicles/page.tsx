"use client";
import React, { useEffect, useState, useCallback } from "react";
import { Plus, Search, Truck, Wrench, Pencil, Trash2, Fuel } from "lucide-react";
import { toast } from "sonner";
import type { FuelType, MaintenanceStatus, MaintenanceType, VehicleStatus, VehicleType } from "@prisma/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Card } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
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
import { MaintenanceStatusBadge, VehicleStatusBadge } from "@/components/shared/status-badge";
import { Skeleton } from "@/components/ui/skeleton";
import { formatCurrency, formatDate, formatNumber } from "@/lib/utils";

interface VehicleItem {
  id: string;
  registrationNumber: string;
  vehicleType: VehicleType;
  make: string;
  model: string;
  year: number;
  capacityKg: number;
  fuelType: FuelType;
  fuelLevelPct: number;
  mileageKm: number;
  status: VehicleStatus;
  nextServiceDate: string | null;
  driver: { user: { name: string } } | null;
}

interface MaintenanceItem {
  id: string;
  vehicleId: string;
  type: MaintenanceType;
  description: string;
  costUsd: number;
  serviceProvider: string | null;
  status: MaintenanceStatus;
  scheduledDate: string;
  completedDate: string | null;
  vehicle: { registrationNumber: string; make: string; model: string };
}

const emptyVehicle = {
  registrationNumber: "",
  vehicleType: "TRUCK" as VehicleType,
  make: "",
  model: "",
  year: "2024",
  capacityKg: "15000",
  fuelType: "DIESEL" as FuelType,
  fuelLevelPct: "100",
  mileageKm: "0",
  status: "AVAILABLE" as VehicleStatus,
};

const emptyMaint = {
  vehicleId: "",
  type: "ROUTINE_SERVICE" as MaintenanceType,
  description: "",
  costUsd: "450",
  serviceProvider: "",
  status: "SCHEDULED" as MaintenanceStatus,
  scheduledDate: new Date().toISOString().slice(0, 10),
};

export default function VehiclesPage() {
  const [vehicles, setVehicles] = useState<VehicleItem[]>([]);
  const [records, setRecords] = useState<MaintenanceItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");

  const [vehOpen, setVehOpen] = useState(false);
  const [editingVeh, setEditingVeh] = useState<VehicleItem | null>(null);
  const [vehForm, setVehForm] = useState(emptyVehicle);
  const [deleteTarget, setDeleteTarget] = useState<VehicleItem | null>(null);

  const [maintOpen, setMaintOpen] = useState(false);
  const [maintForm, setMaintForm] = useState(emptyMaint);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        ...(search ? { search } : {}),
        ...(statusFilter !== "ALL" ? { status: statusFilter } : {}),
      });
      const [vRes, mRes] = await Promise.all([
        fetch(`/api/vehicles?${qs.toString()}`, { cache: "no-store" }),
        fetch("/api/maintenance", { cache: "no-store" }),
      ]);
      if (vRes.ok) setVehicles((await vRes.json()).vehicles || []);
      if (mRes.ok) setRecords((await mRes.json()).records || []);
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function saveVehicle(e: React.FormEvent) {
    e.preventDefault();
    const payload = {
      ...vehForm,
      year: Number(vehForm.year),
      capacityKg: Number(vehForm.capacityKg),
      fuelLevelPct: Number(vehForm.fuelLevelPct),
      mileageKm: Number(vehForm.mileageKm),
    };
    const res = await fetch(editingVeh ? `/api/vehicles/${editingVeh.id}` : "/api/vehicles", {
      method: editingVeh ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      toast.error(data.error || "Could not save vehicle");
      return;
    }
    toast.success(editingVeh ? "Vehicle updated" : "Vehicle added to fleet");
    setVehOpen(false);
    loadAll();
  }

  async function deleteVehicle() {
    if (!deleteTarget) return;
    const res = await fetch(`/api/vehicles/${deleteTarget.id}`, { method: "DELETE" });
    if (res.ok) {
      toast.success("Vehicle deleted");
      setDeleteTarget(null);
      loadAll();
    }
  }

  async function saveMaintenance(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/maintenance", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...maintForm, costUsd: Number(maintForm.costUsd) }),
    });
    const data = await res.json();
    if (!res.ok) {
      toast.error(data.error || "Failed to log maintenance");
      return;
    }
    toast.success("Maintenance record created");
    setMaintOpen(false);
    loadAll();
  }

  async function completeMaintenance(id: string) {
    const res = await fetch(`/api/maintenance/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "COMPLETED", completedDate: new Date().toISOString() }),
    });
    if (res.ok) {
      toast.success("Marked completed; vehicle returned to Available");
      loadAll();
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Vehicle & Fleet Management"
        description="Track fleet registrations, capacity, fuel levels, assigned drivers, and maintenance logs."
        actions={
          <>
            <Button
              variant="outline"
              onClick={() => {
                setMaintForm({ ...emptyMaint, vehicleId: vehicles[0]?.id || "" });
                setMaintOpen(true);
              }}
            >
              <Wrench className="h-4 w-4" />
              Log Maintenance
            </Button>
            <Button
              variant="accent"
              onClick={() => {
                setEditingVeh(null);
                setVehForm(emptyVehicle);
                setVehOpen(true);
              }}
            >
              <Plus className="h-4 w-4" />
              Add Vehicle
            </Button>
          </>
        }
      />

      <Tabs defaultValue="fleet">
        <TabsList>
          <TabsTrigger value="fleet">
            <Truck className="mr-1.5 h-4 w-4" />
            Fleet Vehicles ({vehicles.length})
          </TabsTrigger>
          <TabsTrigger value="maintenance">
            <Wrench className="mr-1.5 h-4 w-4" />
            Maintenance Records ({records.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="fleet" className="space-y-4">
          <Card className="p-4">
            <div className="grid gap-3 md:grid-cols-12">
              <div className="relative md:col-span-8">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <Input
                  placeholder="Search registration number, make, or model..."
                  className="pl-9"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
              <div className="md:col-span-4">
                <NativeSelect value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                  <option value="ALL">All Statuses</option>
                  <option value="AVAILABLE">Available</option>
                  <option value="IN_USE">In Use</option>
                  <option value="MAINTENANCE">Maintenance</option>
                  <option value="RETIRED">Retired</option>
                </NativeSelect>
              </div>
            </div>
          </Card>

          {loading ? (
            <Skeleton className="h-64 rounded-xl" />
          ) : (
            <Card className="overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Registration</TableHead>
                    <TableHead>Vehicle</TableHead>
                    <TableHead>Capacity</TableHead>
                    <TableHead>Fuel / Charge</TableHead>
                    <TableHead>Assigned Driver</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {vehicles.map((v) => (
                    <TableRow key={v.id}>
                      <TableCell className="font-mono text-xs font-bold text-[#123B63]">
                        {v.registrationNumber}
                      </TableCell>
                      <TableCell>
                        <p className="font-medium text-[#172B4D]">
                          {v.make} {v.model} ({v.year})
                        </p>
                        <p className="text-xs text-slate-400">
                          {v.vehicleType.replace("_", " ")} · {formatNumber(v.mileageKm)} km
                        </p>
                      </TableCell>
                      <TableCell className="text-xs font-medium">{formatNumber(v.capacityKg)} kg</TableCell>
                      <TableCell className="text-xs">
                        <span className="inline-flex items-center gap-1">
                          <Fuel className="h-3.5 w-3.5 text-[#1769AA]" />
                          {v.fuelType} · {v.fuelLevelPct}%
                        </span>
                      </TableCell>
                      <TableCell className="text-xs">
                        {v.driver?.user.name || <span className="text-slate-400">Unassigned</span>}
                      </TableCell>
                      <TableCell>
                        <VehicleStatusBadge status={v.status} />
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => {
                              setEditingVeh(v);
                              setVehForm({
                                registrationNumber: v.registrationNumber,
                                vehicleType: v.vehicleType,
                                make: v.make,
                                model: v.model,
                                year: String(v.year),
                                capacityKg: String(v.capacityKg),
                                fuelType: v.fuelType,
                                fuelLevelPct: String(v.fuelLevelPct),
                                mileageKm: String(v.mileageKm),
                                status: v.status,
                              });
                              setVehOpen(true);
                            }}
                          >
                            <Pencil className="h-4 w-4 text-slate-600" />
                          </Button>
                          <Button variant="ghost" size="icon" onClick={() => setDeleteTarget(v)}>
                            <Trash2 className="h-4 w-4 text-rose-500" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="maintenance">
          <Card className="overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Vehicle</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Description</TableHead>
                  <TableHead>Scheduled</TableHead>
                  <TableHead>Cost</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {records.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="font-mono text-xs font-semibold text-[#123B63]">
                      {r.vehicle.registrationNumber}
                    </TableCell>
                    <TableCell className="text-xs font-medium">{r.type.replace(/_/g, " ")}</TableCell>
                    <TableCell className="text-xs text-slate-600 max-w-xs truncate">
                      {r.description}
                    </TableCell>
                    <TableCell className="text-xs text-slate-500">{formatDate(r.scheduledDate)}</TableCell>
                    <TableCell className="text-xs font-semibold">{formatCurrency(r.costUsd)}</TableCell>
                    <TableCell>
                      <MaintenanceStatusBadge status={r.status} />
                    </TableCell>
                    <TableCell className="text-right">
                      {r.status !== "COMPLETED" && r.status !== "CANCELLED" && (
                        <Button size="sm" variant="outline" onClick={() => completeMaintenance(r.id)}>
                          Complete
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Vehicle Dialog */}
      <Dialog open={vehOpen} onOpenChange={setVehOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editingVeh ? "Edit Vehicle" : "Add New Vehicle"}</DialogTitle>
          </DialogHeader>
          <form onSubmit={saveVehicle} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Registration No.</Label>
                <Input
                  required
                  value={vehForm.registrationNumber}
                  onChange={(e) => setVehForm({ ...vehForm, registrationNumber: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label>Type</Label>
                <NativeSelect
                  value={vehForm.vehicleType}
                  onChange={(e) => setVehForm({ ...vehForm, vehicleType: e.target.value as VehicleType })}
                >
                  <option value="TRUCK">Truck</option>
                  <option value="VAN">Van</option>
                  <option value="CARGO_VAN">Cargo Van</option>
                  <option value="TRAILER">Trailer</option>
                  <option value="REFRIGERATED">Refrigerated</option>
                  <option value="BIKE">Bike</option>
                </NativeSelect>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1">
                <Label>Make</Label>
                <Input required value={vehForm.make} onChange={(e) => setVehForm({ ...vehForm, make: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label>Model</Label>
                <Input required value={vehForm.model} onChange={(e) => setVehForm({ ...vehForm, model: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label>Year</Label>
                <Input type="number" required value={vehForm.year} onChange={(e) => setVehForm({ ...vehForm, year: e.target.value })} />
              </div>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1">
                <Label>Capacity (kg)</Label>
                <Input
                  type="number"
                  required
                  value={vehForm.capacityKg}
                  onChange={(e) => setVehForm({ ...vehForm, capacityKg: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label>Fuel Type</Label>
                <NativeSelect
                  value={vehForm.fuelType}
                  onChange={(e) => setVehForm({ ...vehForm, fuelType: e.target.value as FuelType })}
                >
                  <option value="DIESEL">Diesel</option>
                  <option value="ELECTRIC">Electric</option>
                  <option value="HYBRID">Hybrid</option>
                  <option value="PETROL">Petrol</option>
                  <option value="CNG">CNG</option>
                </NativeSelect>
              </div>
              <div className="space-y-1">
                <Label>Status</Label>
                <NativeSelect
                  value={vehForm.status}
                  onChange={(e) => setVehForm({ ...vehForm, status: e.target.value as VehicleStatus })}
                >
                  <option value="AVAILABLE">Available</option>
                  <option value="IN_USE">In Use</option>
                  <option value="MAINTENANCE">Maintenance</option>
                  <option value="RETIRED">Retired</option>
                </NativeSelect>
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setVehOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="accent">
                {editingVeh ? "Save Changes" : "Add Vehicle"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Maintenance Dialog */}
      <Dialog open={maintOpen} onOpenChange={setMaintOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Schedule Maintenance</DialogTitle>
          </DialogHeader>
          <form onSubmit={saveMaintenance} className="space-y-3">
            <div className="space-y-1">
              <Label>Vehicle</Label>
              <NativeSelect
                required
                value={maintForm.vehicleId}
                onChange={(e) => setMaintForm({ ...maintForm, vehicleId: e.target.value })}
              >
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.registrationNumber} — {v.make} {v.model}
                  </option>
                ))}
              </NativeSelect>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Service Type</Label>
                <NativeSelect
                  value={maintForm.type}
                  onChange={(e) => setMaintForm({ ...maintForm, type: e.target.value as MaintenanceType })}
                >
                  <option value="ROUTINE_SERVICE">Routine Service</option>
                  <option value="OIL_CHANGE">Oil Change</option>
                  <option value="TIRE_REPLACEMENT">Tire Replacement</option>
                  <option value="BRAKE_INSPECTION">Brake Inspection</option>
                  <option value="ENGINE_REPAIR">Engine Repair</option>
                  <option value="BATTERY_CHECK">Battery Check</option>
                  <option value="INSPECTION">Inspection</option>
                </NativeSelect>
              </div>
              <div className="space-y-1">
                <Label>Status</Label>
                <NativeSelect
                  value={maintForm.status}
                  onChange={(e) => setMaintForm({ ...maintForm, status: e.target.value as MaintenanceStatus })}
                >
                  <option value="SCHEDULED">Scheduled</option>
                  <option value="IN_PROGRESS">In Progress</option>
                  <option value="COMPLETED">Completed</option>
                </NativeSelect>
              </div>
            </div>
            <div className="space-y-1">
              <Label>Description</Label>
              <Input
                required
                value={maintForm.description}
                onChange={(e) => setMaintForm({ ...maintForm, description: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Cost (USD)</Label>
                <Input
                  type="number"
                  value={maintForm.costUsd}
                  onChange={(e) => setMaintForm({ ...maintForm, costUsd: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label>Scheduled Date</Label>
                <Input
                  type="date"
                  required
                  value={maintForm.scheduledDate}
                  onChange={(e) => setMaintForm({ ...maintForm, scheduledDate: e.target.value })}
                />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setMaintOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="secondary">
                Save Record
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={Boolean(deleteTarget)} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete vehicle {deleteTarget?.registrationNumber}?</AlertDialogTitle>
            <AlertDialogDescription>
              Maintenance history linked to this vehicle will also be removed.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={deleteVehicle}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
