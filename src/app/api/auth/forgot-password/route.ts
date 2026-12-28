import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { generateResetToken } from "@/lib/auth";
import { forgotPasswordSchema } from "@/lib/validators";
import { logActivity } from "@/lib/activity";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = forgotPasswordSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid email" },
        { status: 400 }
      );
    }

    const { email } = parsed.data;
    const user = await prisma.user.findUnique({ where: { email } });

    // Always return generic success message to prevent email enumeration
    let devResetUrl: string | undefined;

    if (user && user.isActive) {
      const { raw, hashed, expires } = generateResetToken();
      await prisma.user.update({
        where: { id: user.id },
        data: { resetToken: hashed, resetExpires: expires },
      });

      const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
      const resetUrl = `${appUrl}/reset-password?token=${raw}`;

      if (process.env.NODE_ENV !== "production") {
        console.log(`[FleetFlow Auth] Password reset URL for ${email}: ${resetUrl}`);
        devResetUrl = resetUrl;
      }

      await logActivity({
        userId: user.id,
        action: "FORGOT_PASSWORD_REQUEST",
        entity: "User",
        entityId: user.id,
      });
    }

    return NextResponse.json({
      message: "If an account exists with that email, a password reset link has been sent.",
      ...(devResetUrl ? { devResetUrl } : {}),
    });
  } catch (err) {
    console.error("[Forgot Password]", err);
    return NextResponse.json({ error: "Unable to process request" }, { status: 500 });
  }
}
