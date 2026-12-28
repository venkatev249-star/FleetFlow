import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

interface KpiCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  icon: LucideIcon;
  tone?: "primary" | "secondary" | "accent" | "amber" | "slate";
  trend?: string;
}

const toneStyles: Record<NonNullable<KpiCardProps["tone"]>, { bg: string; text: string }> = {
  primary: { bg: "bg-[#123B63]/10", text: "text-[#123B63]" },
  secondary: { bg: "bg-[#1769AA]/10", text: "text-[#1769AA]" },
  accent: { bg: "bg-[#20B486]/15", text: "text-[#147A5A]" },
  amber: { bg: "bg-amber-50", text: "text-amber-700" },
  slate: { bg: "bg-slate-100", text: "text-slate-700" },
};

export function KpiCard({
  title,
  value,
  subtitle,
  icon: Icon,
  tone = "primary",
  trend,
}: KpiCardProps) {
  const style = toneStyles[tone];
  return (
    <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-card transition-all hover:shadow-md hover:border-slate-300/80">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{title}</p>
          <p className="mt-2 text-2xl font-bold tracking-tight text-[#172B4D]">{value}</p>
          {(subtitle || trend) && (
            <div className="mt-1.5 flex items-center gap-2 text-xs text-slate-500">
              {trend && (
                <span className="inline-flex items-center rounded-md bg-[#20B486]/15 px-1.5 py-0.5 font-medium text-[#147A5A]">
                  {trend}
                </span>
              )}
              {subtitle && <span className="truncate">{subtitle}</span>}
            </div>
          )}
        </div>
        <div className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-xl", style.bg)}>
          <Icon className={cn("h-5 w-5", style.text)} />
        </div>
      </div>
    </div>
  );
}
