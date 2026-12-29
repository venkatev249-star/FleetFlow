import { redirect } from "next/navigation";
import { getSessionFromCookies, SAFE_USER_SELECT } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { AppProvider, type AuthUser } from "@/components/providers/auth-socket-provider";
import { AppShell } from "@/components/layout/app-shell";

export const dynamic = "force-dynamic";

export default async function AuthenticatedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getSessionFromCookies();
  if (!session) {
    redirect("/login");
  }

  let initialUser: AuthUser | null = null;
  try {
    const dbUser = await prisma.user.findUnique({
      where: { id: session.userId },
      select: {
        ...SAFE_USER_SELECT,
        driverProfile: {
          select: {
            id: true,
            licenseNumber: true,
            licenseClass: true,
            licenseExpiry: true,
            availability: true,
            rating: true,
            totalDeliveries: true,
            onTimeDeliveries: true,
            assignedVehicle: {
              select: {
                id: true,
                registrationNumber: true,
                make: true,
                model: true,
                vehicleType: true,
              },
            },
          },
        },
      },
    });

    if (!dbUser || !dbUser.isActive) {
      redirect("/login?expired=1");
    }

    initialUser = {
      ...dbUser,
      lastLoginAt: dbUser.lastLoginAt ? dbUser.lastLoginAt.toISOString() : null,
      driverProfile: dbUser.driverProfile
        ? {
            ...dbUser.driverProfile,
            licenseExpiry: dbUser.driverProfile.licenseExpiry.toISOString(),
          }
        : null,
    };
  } catch (err) {
    // Allow re-throw of Next.js redirect
    if (err instanceof Error && err.message.includes("NEXT_REDIRECT")) {
      throw err;
    }
    initialUser = null;
  }

  return (
    <AppProvider initialUser={initialUser}>
      <AppShell>{children}</AppShell>
    </AppProvider>
  );
}
