"use client";
import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Truck, Lock, Mail, ArrowRight, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const schema = z.object({
  email: z.string().email("Enter a valid email"),
  password: z.string().min(1, "Password is required"),
});

type FormValues = z.infer<typeof schema>;

const DEMO_ACCOUNTS = [
  { label: "Super Admin", email: "superadmin@fleetflow.io" },
  { label: "Admin", email: "admin@fleetflow.io" },
  { label: "Fleet Manager", email: "manager@fleetflow.io" },
  { label: "Driver", email: "driver1@fleetflow.io" },
  { label: "Customer", email: "customer@fleetflow.io" },
];

export default function LoginPage() {
  const router = useRouter();
  const [submitting, setSubmitting] = useState(false);

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<FormValues>({ resolver: zodResolver(schema) });

  async function onSubmit(values: FormValues) {
    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Sign in failed");
        return;
      }
      toast.success(`Welcome back, ${data.user.name}`);
      router.push(data.redirectTo || "/dashboard");
      router.refresh();
    } catch {
      toast.error("Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-12 bg-[#F5F7FB]">
      {/* Left branding panel */}
      <div className="hidden lg:col-span-5 lg:flex flex-col justify-between bg-gradient-to-br from-[#123B63] to-[#1769AA] p-12 text-white">
        <Link href="/" className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#20B486]">
            <Truck className="h-5 w-5" />
          </div>
          <span className="text-2xl font-bold tracking-tight">FleetFlow</span>
        </Link>

        <div>
          <h1 className="text-3xl font-bold leading-tight">
            Command your entire logistics network from one secure workspace.
          </h1>
          <p className="mt-4 text-blue-100/90 leading-relaxed">
            Real-time shipment visibility, automated driver dispatch, predictive fleet maintenance,
            warehouse inventory, and enterprise analytics.
          </p>
          <div className="mt-8 space-y-3 text-sm text-blue-100">
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="h-4 w-4 text-[#20B486]" />
              <span>HTTP-only JWT session authentication &amp; strict RBAC</span>
            </div>
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="h-4 w-4 text-[#20B486]" />
              <span>Isolated dashboards for Admin, Manager, Driver &amp; Customer</span>
            </div>
          </div>
        </div>

        <p className="text-xs text-blue-200/70">&copy; {new Date().getFullYear()} FleetFlow Logistics Platform</p>
      </div>

      {/* Right form panel */}
      <div className="flex items-center justify-center p-6 sm:p-10 lg:col-span-7">
        <div className="w-full max-w-md space-y-6">
          <div className="lg:hidden flex items-center gap-2.5 mb-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#123B63] text-white">
              <Truck className="h-5 w-5" />
            </div>
            <span className="text-xl font-bold text-[#123B63]">FleetFlow</span>
          </div>

          <div>
            <h2 className="text-2xl font-bold tracking-tight text-[#123B63]">Sign in to FleetFlow</h2>
            <p className="mt-1 text-sm text-slate-500">
              Enter your credentials to access your role-based workspace.
            </p>
          </div>

          <form
            onSubmit={handleSubmit(onSubmit)}
            className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-card"
          >
            <div className="space-y-1.5">
              <Label htmlFor="email">Email Address</Label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <Input
                  id="email"
                  type="email"
                  placeholder="you@company.com"
                  className="pl-9"
                  {...register("email")}
                />
              </div>
              {errors.email && <p className="text-xs text-red-600">{errors.email.message}</p>}
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="password">Password</Label>
                <Link
                  href="/forgot-password"
                  className="text-xs font-medium text-[#1769AA] hover:underline"
                >
                  Forgot password?
                </Link>
              </div>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <Input
                  id="password"
                  type="password"
                  placeholder="••••••••"
                  className="pl-9"
                  {...register("password")}
                />
              </div>
              {errors.password && <p className="text-xs text-red-600">{errors.password.message}</p>}
            </div>

            <Button type="submit" className="w-full" size="lg" disabled={submitting}>
              {submitting ? "Signing in..." : "Sign In"}
              <ArrowRight className="h-4 w-4" />
            </Button>
          </form>

          {/* Seeded role quick-fill helper for evaluation */}
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Local Seed Accounts (Password: <span className="font-mono text-[#123B63]">Password@123</span>)
            </p>
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  onClick={() => {
                    setValue("email", acc.email, { shouldValidate: true });
                    setValue("password", "Password@123", { shouldValidate: true });
                  }}
                  className="rounded-md border border-slate-200 bg-[#F5F7FB] px-2.5 py-1 text-xs font-medium text-[#123B63] transition hover:border-[#1769AA] hover:bg-blue-50"
                >
                  {acc.label}
                </button>
              ))}
            </div>
          </div>

          <p className="text-center text-sm text-slate-600">
            New to FleetFlow?{" "}
            <Link href="/register" className="font-semibold text-[#1769AA] hover:underline">
              Create an account
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
