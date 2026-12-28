import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { hashPassword, hashResetToken } from "@/lib/auth";
import { resetPasswordSchema } from "@/lib/validators";
import { logActivity } from "@/lib/activity";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = resetPasswordSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid reset request" },
        { status: 400 }
      );
    }

    const hashed = hashResetToken(parsed.data.token);
    const user = await prisma.user.findFirst({
      where: {
        resetToken: hashed,
        resetExpires: { gt: new Date() },
      },
    });

    if (!user) {
      return NextResponse.json(
        { error: "Reset token is invalid or has expired" },
        { status: 400 }
      );
    }

    const passwordHash = await hashPassword(parsed.data.password);
    await prisma.user.update({
      where: { id: user.id },
      data: {
        passwordHash,
        resetToken: null,
        resetExpires: null,
      },
    });

    await logActivity({
      userId: user.id,
      action: "RESET_PASSWORD",
      entity: "User",
      entityId: user.id,
    });

    return NextResponse.json({ message: "Password has been reset successfully. You can now sign in." });
  } catch (err) {
    console.error("[Reset Password]", err);
    return NextResponse.json({ error: "Unable to reset password" }, { status: 500 });
  }
}
