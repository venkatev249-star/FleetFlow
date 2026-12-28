"use client";
import React, { useState } from "react";
import Link from "next/link";
import { Truck, ArrowLeft, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [submittedMsg, setSubmittedMsg] = useState<string | null>(null);
  const [devResetUrl, setDevResetUrl] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Unable to send reset link");
        return;
      }
      setSubmittedMsg(data.message);
      if (data.devResetUrl) setDevResetUrl(data.devResetUrl);
    } catch {
      toast.error("Network error");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F5F7FB] p-6">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center">
          <Link href="/" className="inline-flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#123B63] text-white">
              <Truck className="h-5 w-5" />
            </div>
            <span className="text-2xl font-bold text-[#123B63]">FleetFlow</span>
          </Link>
          <h1 className="mt-4 text-2xl font-bold text-[#172B4D]">Reset your password</h1>
          <p className="mt-1 text-sm text-slate-500">
            Enter your account email to receive a secure password reset token.
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-card">
          {submittedMsg ? (
            <div className="space-y-4">
              <div className="flex items-start gap-2.5 rounded-lg bg-[#20B486]/10 p-3 text-sm text-[#147A5A]">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" />
                <p>{submittedMsg}</p>
              </div>
              {devResetUrl && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                  <p className="font-semibold">Development Mode Reset Link:</p>
                  <Link href={devResetUrl} className="mt-1 block break-all text-[#1769AA] underline">
                    {devResetUrl}
                  </Link>
                </div>
              )}
              <Button asChild variant="outline" className="w-full">
                <Link href="/login">Back to Sign In</Link>
              </Button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="email">Email Address</Label>
                <Input
                  id="email"
                  type="email"
                  required
                  placeholder="you@company.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
              <Button type="submit" className="w-full" disabled={loading}>
                {loading ? "Requesting..." : "Send Reset Link"}
              </Button>
            </form>
          )}
        </div>

        <div className="text-center">
          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-[#123B63]"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to login
          </Link>
        </div>
      </div>
    </div>
  );
}
