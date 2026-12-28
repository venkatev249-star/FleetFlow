"use client";
import React, { useEffect, useState, useCallback } from "react";
import { Plus, Warehouse, Boxes, AlertTriangle, Trash2, MapPin } from "lucide-react";
import { toast } from "sonner";
import type { WarehouseStatus } from "@prisma/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Progress } from "@/components/ui/progress";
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
import { PageHeader } from "@/components/shared/page-header";
import { WarehouseStatusBadge } from "@/components/shared/status-badge";
import { formatCurrency, formatNumber } from "@/lib/utils";

interface InventoryItem {
  id: string;
  warehouseId: string;
  sku: string;
  itemName: string;
  category: string;
  quantity: number;
  unit: string;
  reorderLevel: number;
  unitValueUsd: number;
  warehouse?: { code: string; name: string };
}

interface WarehouseItem {
  id: string;
  code: string;
  name: string;
  address: string;
  city: string;
  state: string;
  country: string;
  capacityUnits: number;
  occupiedUnits: number;
  managerName: string | null;
  contactPhone: string | null;
  status: WarehouseStatus;
  _count: { inventory: number; incomingShipments: number; outgoingShipments: number };
}

export default function WarehousesPage() {
  const [warehouses, setWarehouses] = useState<WarehouseItem[]>([]);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [whOpen, setWhOpen] = useState(false);
  const [invOpen, setInvOpen] = useState(false);

  const [whForm, setWhForm] = useState({
    code: "",
    name: "",
    address: "",
    city: "",
    state: "",
    country: "USA",
    latitude: "39.7392",
    longitude: "-104.9903",
    capacityUnits: "10000",
    occupiedUnits: "0",
    managerName: "",
    contactPhone: "",
    status: "OPERATIONAL" as WarehouseStatus,
  });

  const [invForm, setInvForm] = useState({
    warehouseId: "",
    sku: "",
    itemName: "",
    category: "Electronics",
    quantity: "100",
    unit: "units",
    reorderLevel: "20",
    unitValueUsd: "50",
  });

  const load = useCallback(async () => {
    const [wRes, iRes] = await Promise.all([
      fetch("/api/warehouses", { cache: "no-store" }),
      fetch("/api/inventory", { cache: "no-store" }),
    ]);
    if (wRes.ok) {
      const wd = await wRes.json();
      setWarehouses(wd.warehouses || []);
    }
    if (iRes.ok) {
      const id = await iRes.json();
      setInventory(id.items || []);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function saveWarehouse(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/warehouses", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...whForm,
        latitude: Number(whForm.latitude),
        longitude: Number(whForm.longitude),
        capacityUnits: Number(whForm.capacityUnits),
        occupiedUnits: Number(whForm.occupiedUnits),
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      toast.error(data.error || "Failed to add warehouse");
      return;
    }
    toast.success("Warehouse added");
    setWhOpen(false);
    load();
  }

  async function saveInventory(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/inventory", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...invForm,
        quantity: Number(invForm.quantity),
        reorderLevel: Number(invForm.reorderLevel),
        unitValueUsd: Number(invForm.unitValueUsd),
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      toast.error(data.error || "Failed to add SKU");
      return;
    }
    toast.success("Inventory item added");
    setInvOpen(false);
    load();
  }

  async function deleteWarehouse(id: string) {
    const res = await fetch(`/api/warehouses/${id}`, { method: "DELETE" });
    if (res.ok) {
      toast.success("Warehouse removed");
      load();
    }
  }

  async function deleteInventory(id: string) {
    const res = await fetch(`/api/inventory/${id}`, { method: "DELETE" });
    if (res.ok) {
      toast.success("Inventory item removed");
      load();
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Warehouse & Inventory Management"
        description="Monitor storage capacity, incoming/outgoing freight flows, and SKU stock levels."
        actions={
          <>
            <Button
              variant="outline"
              onClick={() => {
                setInvForm((f) => ({ ...f, warehouseId: warehouses[0]?.id || "" }));
                setInvOpen(true);
              }}
            >
              <Boxes className="h-4 w-4" />
              Add Inventory SKU
            </Button>
            <Button variant="accent" onClick={() => setWhOpen(true)}>
              <Plus className="h-4 w-4" />
              Add Warehouse
            </Button>
          </>
        }
      />

      <Tabs defaultValue="warehouses">
        <TabsList>
          <TabsTrigger value="warehouses">
            <Warehouse className="mr-1.5 h-4 w-4" />
            Warehouses ({warehouses.length})
          </TabsTrigger>
          <TabsTrigger value="inventory">
            <Boxes className="mr-1.5 h-4 w-4" />
            Inventory SKUs ({inventory.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="warehouses">
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {warehouses.map((w) => {
              const pct =
                w.capacityUnits > 0
                  ? Math.min(100, Math.round((w.occupiedUnits / w.capacityUnits) * 100))
                  : 0;
              const available = Math.max(0, w.capacityUnits - w.occupiedUnits);
              return (
                <Card key={w.id} className="flex flex-col">
                  <CardHeader className="pb-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="font-mono text-xs font-bold text-[#1769AA]">{w.code}</span>
                        <CardTitle className="mt-1">{w.name}</CardTitle>
                      </div>
                      <WarehouseStatusBadge status={w.status} />
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-4 flex-1">
                    <p className="flex items-center gap-1.5 text-xs text-slate-500">
                      <MapPin className="h-3.5 w-3.5 text-slate-400" />
                      {w.city}, {w.state}, {w.country}
                    </p>
                    <div className="space-y-1.5">
                      <div className="flex justify-between text-xs">
                        <span className="text-slate-500">Storage Utilization</span>
                        <span className="font-semibold text-[#123B63]">{pct}%</span>
                      </div>
                      <Progress
                        value={pct}
                        indicatorClassName={
                          pct >= 90 ? "bg-rose-500" : pct >= 75 ? "bg-amber-500" : "bg-[#20B486]"
                        }
                      />
                      <div className="flex justify-between text-[11px] text-slate-400">
                        <span>Occupied: {formatNumber(w.occupiedUnits)}</span>
                        <span>Available: {formatNumber(available)}</span>
                      </div>
                    </div>
                    <div className="grid grid-cols-3 gap-2 rounded-lg bg-[#F5F7FB] p-3 text-center">
                      <div>
                        <p className="text-sm font-bold text-[#123B63]">{w._count.inventory}</p>
                        <p className="text-[10px] text-slate-500">SKUs</p>
                      </div>
                      <div>
                        <p className="text-sm font-bold text-[#1769AA]">
                          {w._count.incomingShipments}
                        </p>
                        <p className="text-[10px] text-slate-500">Incoming</p>
                      </div>
                      <div>
                        <p className="text-sm font-bold text-[#20B486]">
                          {w._count.outgoingShipments}
                        </p>
                        <p className="text-[10px] text-slate-500">Outgoing</p>
                      </div>
                    </div>
                    <div className="flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500">
                      <span>Mgr: {w.managerName || "—"}</span>
                      <Button variant="ghost" size="icon" onClick={() => deleteWarehouse(w.id)}>
                        <Trash2 className="h-4 w-4 text-rose-500" />
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </TabsContent>

        <TabsContent value="inventory">
          <Card className="overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>SKU</TableHead>
                  <TableHead>Item Name</TableHead>
                  <TableHead>Warehouse</TableHead>
                  <TableHead>Category</TableHead>
                  <TableHead>Stock</TableHead>
                  <TableHead>Unit Value</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {inventory.map((it) => {
                  const low = it.quantity <= it.reorderLevel;
                  return (
                    <TableRow key={it.id}>
                      <TableCell className="font-mono text-xs font-bold text-[#123B63]">
                        {it.sku}
                      </TableCell>
                      <TableCell className="font-medium text-xs">{it.itemName}</TableCell>
                      <TableCell className="text-xs text-slate-600">
                        {it.warehouse?.name || "—"}
                      </TableCell>
                      <TableCell className="text-xs">{it.category}</TableCell>
                      <TableCell className="text-xs">
                        <span
                          className={`inline-flex items-center gap-1 font-semibold ${
                            low ? "text-rose-600" : "text-[#147A5A]"
                          }`}
                        >
                          {low && <AlertTriangle className="h-3.5 w-3.5" />}
                          {formatNumber(it.quantity)} {it.unit}
                        </span>
                      </TableCell>
                      <TableCell className="text-xs">{formatCurrency(it.unitValueUsd)}</TableCell>
                      <TableCell className="text-right">
                        <Button variant="ghost" size="icon" onClick={() => deleteInventory(it.id)}>
                          <Trash2 className="h-4 w-4 text-rose-500" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Add Warehouse Dialog */}
      <Dialog open={whOpen} onOpenChange={setWhOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Add Warehouse</DialogTitle>
          </DialogHeader>
          <form onSubmit={saveWarehouse} className="space-y-3">
            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1">
                <Label>Code</Label>
                <Input required placeholder="WH-DEN-06" value={whForm.code} onChange={(e) => setWhForm({ ...whForm, code: e.target.value })} />
              </div>
              <div className="col-span-2 space-y-1">
                <Label>Name</Label>
                <Input required value={whForm.name} onChange={(e) => setWhForm({ ...whForm, name: e.target.value })} />
              </div>
            </div>
            <div className="space-y-1">
              <Label>Address</Label>
              <Input required value={whForm.address} onChange={(e) => setWhForm({ ...whForm, address: e.target.value })} />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1">
                <Label>City</Label>
                <Input required value={whForm.city} onChange={(e) => setWhForm({ ...whForm, city: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label>State</Label>
                <Input required value={whForm.state} onChange={(e) => setWhForm({ ...whForm, state: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label>Capacity</Label>
                <Input type="number" required value={whForm.capacityUnits} onChange={(e) => setWhForm({ ...whForm, capacityUnits: e.target.value })} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Manager Name</Label>
                <Input value={whForm.managerName} onChange={(e) => setWhForm({ ...whForm, managerName: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label>Contact Phone</Label>
                <Input value={whForm.contactPhone} onChange={(e) => setWhForm({ ...whForm, contactPhone: e.target.value })} />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setWhOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="accent">
                Save Warehouse
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Add Inventory Dialog */}
      <Dialog open={invOpen} onOpenChange={setInvOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add Inventory Item</DialogTitle>
          </DialogHeader>
          <form onSubmit={saveInventory} className="space-y-3">
            <div className="space-y-1">
              <Label>Warehouse</Label>
              <NativeSelect required value={invForm.warehouseId} onChange={(e) => setInvForm({ ...invForm, warehouseId: e.target.value })}>
                {warehouses.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name} ({w.code})
                  </option>
                ))}
              </NativeSelect>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>SKU</Label>
                <Input required placeholder="SKU-XX-9001" value={invForm.sku} onChange={(e) => setInvForm({ ...invForm, sku: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label>Category</Label>
                <Input required value={invForm.category} onChange={(e) => setInvForm({ ...invForm, category: e.target.value })} />
              </div>
            </div>
            <div className="space-y-1">
              <Label>Item Name</Label>
              <Input required value={invForm.itemName} onChange={(e) => setInvForm({ ...invForm, itemName: e.target.value })} />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1">
                <Label>Quantity</Label>
                <Input type="number" required value={invForm.quantity} onChange={(e) => setInvForm({ ...invForm, quantity: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label>Reorder Level</Label>
                <Input type="number" required value={invForm.reorderLevel} onChange={(e) => setInvForm({ ...invForm, reorderLevel: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label>Unit Value ($)</Label>
                <Input type="number" required value={invForm.unitValueUsd} onChange={(e) => setInvForm({ ...invForm, unitValueUsd: e.target.value })} />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setInvOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="secondary">
                Add Item
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
