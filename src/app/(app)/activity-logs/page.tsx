"use client";
import React, { useEffect, useState } from "react";
import { Activity } from "lucide-react";
import { Card } from "@/components/ui/card";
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
import type { Role } from "@prisma/client";

interface LogRow {
  id: string;
  action: string;
  entity: string;
  entityId: string | null;
  details: Record<string, unknown> | null;
  createdAt: string;
  user: { name: string; email: string; role: Role } | null;
}

export default function ActivityLogsPage() {
  const [logs, setLogs] = useState<LogRow[]>([]);

  useEffect(() => {
    fetch("/api/activity-logs?limit=100", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { logs: [] }))
      .then((d) => setLogs(d.logs || []));
  }, []);

  return (
    <div className="space-y-5">
      <PageHeader
        title="System Activity Logs"
        description="Audit trail of authentication, dispatch, fleet, and configuration events."
      />
      <Card className="overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Event</TableHead>
              <TableHead>Actor</TableHead>
              <TableHead>Entity</TableHead>
              <TableHead>Details</TableHead>
              <TableHead className="text-right">Timestamp</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {logs.map((l) => (
              <TableRow key={l.id}>
                <TableCell className="font-mono text-xs font-semibold text-[#123B63]">
                  <span className="inline-flex items-center gap-1.5">
                    <Activity className="h-3.5 w-3.5 text-[#20B486]" />
                    {l.action}
                  </span>
                </TableCell>
                <TableCell className="text-xs">
                  {l.user ? (
                    <div className="flex items-center gap-2">
                      <span className="font-medium">{l.user.name}</span>
                      <RoleBadge role={l.user.role} />
                    </div>
                  ) : (
                    <span className="text-slate-400">System</span>
                  )}
                </TableCell>
                <TableCell className="text-xs font-medium">{l.entity}</TableCell>
                <TableCell className="text-xs text-slate-500 max-w-xs truncate font-mono">
                  {l.details ? JSON.stringify(l.details) : "—"}
                </TableCell>
                <TableCell className="text-right text-xs text-slate-500 whitespace-nowrap">
                  {formatDateTime(l.createdAt)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
    </div>
  );
}
