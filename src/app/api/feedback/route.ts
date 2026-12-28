import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth, isStaff } from "@/lib/rbac";
import { createFeedbackSchema } from "@/lib/validators";
import { notifyStaff } from "@/lib/activity";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const feedbacks = await prisma.feedback.findMany({
    where: isStaff(auth.session.role) ? undefined : { userId: auth.session.userId },
    include: {
      user: { select: { id: true, name: true, email: true, company: true } },
      shipment: { select: { id: true, trackingCode: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 50,
  });

  return NextResponse.json({ feedbacks });
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const body = await req.json();
  const parsed = createFeedbackSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid feedback" },
      { status: 400 }
    );
  }

  if (parsed.data.shipmentId && auth.session.role === "CUSTOMER") {
    const own = await prisma.shipment.findFirst({
      where: { id: parsed.data.shipmentId, customerId: auth.session.userId },
    });
    if (!own) {
      return NextResponse.json({ error: "Invalid shipment reference" }, { status: 403 });
    }
  }

  const feedback = await prisma.feedback.create({
    data: {
      userId: auth.session.userId,
      shipmentId: parsed.data.shipmentId || null,
      rating: parsed.data.rating,
      category: parsed.data.category,
      comment: parsed.data.comment,
    },
  });

  await notifyStaff({
    title: "New customer feedback",
    message: `${auth.session.name} submitted a ${feedback.rating}/5 rating (${feedback.category}).`,
    type: feedback.rating <= 2 ? "WARNING" : "INFO",
    link: "/dashboard",
  });

  return NextResponse.json({ feedback }, { status: 201 });
}
