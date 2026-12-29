import "dotenv/config";
import http from "http";
import type { ParsedUrlQuery } from "querystring";
import type { UrlWithParsedQuery } from "url";
import next from "next";
import { Server as SocketIOServer } from "socket.io";
import { jwtVerify } from "jose";
import { PrismaClient } from "@prisma/client";

const dev = process.env.NODE_ENV !== "production";
// Always bind to 0.0.0.0 on cloud platforms like Render (OS sets HOSTNAME to container ID).
const hostname = process.env.BIND_HOST || "0.0.0.0";
const port = parseInt(process.env.PORT || "3000", 10);
const cookieName = process.env.SESSION_COOKIE_NAME || "fleetflow_session";

function parseRequestUrl(rawUrl: string, hostHeader?: string): UrlWithParsedQuery {
  const url = new URL(rawUrl, `http://${hostHeader || "localhost"}`);
  const query: ParsedUrlQuery = {};
  url.searchParams.forEach((value, key) => {
    const existing = query[key];
    if (existing === undefined) {
      query[key] = value;
    } else if (Array.isArray(existing)) {
      existing.push(value);
    } else {
      query[key] = [existing, value];
    }
  });
  // Mirror relative-URL shape expected by Next.js (null host/protocol/slashes prevents 308 loops).
  const relativeHref = `${url.pathname}${url.search}`;
  return {
    auth: null,
    hash: url.hash || null,
    host: null,
    hostname: null,
    href: relativeHref,
    path: relativeHref,
    pathname: url.pathname,
    port: null,
    protocol: null,
    query,
    search: url.search || null,
    slashes: null,
  };
}

const prisma = new PrismaClient();

function getSecretKey(): Uint8Array {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 16) {
    return new TextEncoder().encode("fleetflow-dev-only-insecure-secret-key-change-me");
  }
  return new TextEncoder().encode(secret);
}

function parseCookieHeader(header: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  header.split(";").forEach((part) => {
    const idx = part.indexOf("=");
    if (idx > 0) {
      const k = part.slice(0, idx).trim();
      const v = part.slice(idx + 1).trim();
      out[k] = decodeURIComponent(v);
    }
  });
  return out;
}

function computeBearing(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const y = Math.sin(((lon2 - lon1) * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180);
  const x =
    Math.cos((lat1 * Math.PI) / 180) * Math.sin((lat2 * Math.PI) / 180) -
    Math.sin((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.cos(((lon2 - lon1) * Math.PI) / 180);
  return Math.round(((Math.atan2(y, x) * 180) / Math.PI + 360) % 360);
}

const g = globalThis as unknown as {
  __io?: SocketIOServer;
  __simRunning?: boolean;
  __simTimer?: NodeJS.Timeout | null;
  __startSim?: () => void;
  __stopSim?: () => void;
  __runSimTick?: () => Promise<number>;
};

async function runSimulationTick(): Promise<number> {
  const io = g.__io;
  const activeShipments = await prisma.shipment.findMany({
    where: {
      status: { in: ["PICKED_UP", "IN_TRANSIT", "OUT_FOR_DELIVERY"] },
    },
    include: {
      trackingEvents: {
        orderBy: { recordedAt: "desc" },
        take: 1,
      },
      vehicle: { select: { id: true, registrationNumber: true } },
      driver: { select: { id: true, user: { select: { name: true } } } },
    },
    take: 25,
  });

  let updatedCount = 0;

  for (const shipment of activeShipments) {
    const last = shipment.trackingEvents[0];
    const currentLat = last ? last.latitude : shipment.pickupLat;
    const currentLng = last ? last.longitude : shipment.pickupLng;

    const dLat = shipment.deliveryLat - currentLat;
    const dLng = shipment.deliveryLng - currentLng;
    const distSq = dLat * dLat + dLng * dLng;

    // Move ~6% closer per tick, looping gently near destination so demo stays alive
    let nextLat: number;
    let nextLng: number;
    let speedKmh: number;
    let locationName: string;

    if (distSq < 0.004) {
      // Near destination — hold close to destination with tiny jitter
      nextLat = shipment.deliveryLat - (shipment.deliveryLat - shipment.pickupLat) * 0.04;
      nextLng = shipment.deliveryLng - (shipment.deliveryLng - shipment.pickupLng) * 0.04;
      speedKmh = Math.round(18 + Math.random() * 14);
      locationName = `Approaching ${shipment.deliveryCity} (Simulated GPS)`;
    } else {
      const step = 0.065;
      nextLat = currentLat + dLat * step + (Math.random() - 0.5) * 0.008;
      nextLng = currentLng + dLng * step + (Math.random() - 0.5) * 0.008;
      speedKmh = Math.round(58 + Math.random() * 28);
      locationName = `En route to ${shipment.deliveryCity} (Simulated GPS)`;
    }

    const heading = computeBearing(currentLat, currentLng, nextLat, nextLng);

    const event = await prisma.shipmentTracking.create({
      data: {
        shipmentId: shipment.id,
        status: shipment.status,
        latitude: Number(nextLat.toFixed(5)),
        longitude: Number(nextLng.toFixed(5)),
        locationName,
        speedKmh,
        heading,
        notes: "Simulated GPS telemetry update (no hardware GPS attached)",
        isSimulated: true,
      },
    });

    if (shipment.vehicleId) {
      await prisma.vehicle.update({
        where: { id: shipment.vehicleId },
        data: { currentLat: event.latitude, currentLng: event.longitude },
      });
    }

    if (shipment.driverId) {
      await prisma.driver.update({
        where: { id: shipment.driverId },
        data: { currentLat: event.latitude, currentLng: event.longitude },
      });
    }

    if (io) {
      const payload = {
        shipmentId: shipment.id,
        trackingCode: shipment.trackingCode,
        status: shipment.status,
        latitude: event.latitude,
        longitude: event.longitude,
        locationName: event.locationName,
        speedKmh: event.speedKmh,
        heading: event.heading,
        isSimulated: true,
        recordedAt: event.recordedAt.toISOString(),
        vehicleReg: shipment.vehicle?.registrationNumber ?? null,
        driverName: shipment.driver?.user?.name ?? null,
        trackingEvent: {
          ...event,
          recordedAt: event.recordedAt.toISOString(),
        },
      };
      io.emit("fleet:location", payload);
      io.to(`shipment:${shipment.id}`).emit("shipment:tracking", payload);
    }

    updatedCount += 1;
  }

  return updatedCount;
}

function startSimulation() {
  if (process.env.ENABLE_GPS_SIMULATION === "false") return;
  if (g.__simTimer) return;
  const intervalMs = Math.max(3000, parseInt(process.env.GPS_SIMULATION_INTERVAL_MS || "6000", 10));
  g.__simRunning = true;
  g.__simTimer = setInterval(() => {
    runSimulationTick().catch((err) => {
      console.error("[FleetFlow Sim] Tick error:", err?.message || err);
    });
  }, intervalMs);
  g.__io?.emit("simulation:status", { running: true });
  console.log(`[FleetFlow] Simulated GPS telemetry started (interval: ${intervalMs}ms)`);
}

function stopSimulation() {
  if (g.__simTimer) {
    clearInterval(g.__simTimer);
    g.__simTimer = null;
  }
  g.__simRunning = false;
  g.__io?.emit("simulation:status", { running: false });
  console.log("[FleetFlow] Simulated GPS telemetry stopped");
}

g.__startSim = startSimulation;
g.__stopSim = stopSimulation;
g.__runSimTick = runSimulationTick;

async function main() {
  const app = next({ dev, dir: process.cwd(), hostname, port });
  const handle = app.getRequestHandler();

  await app.prepare();

  const server = http.createServer(async (req, res) => {
    try {
      const parsedUrl = parseRequestUrl(req.url || "/", req.headers.host);
      await handle(req, res, parsedUrl);
    } catch (err) {
      console.error("[FleetFlow] Request handler error:", req.method, req.url, err);
      if (!res.headersSent) {
        res.statusCode = 500;
        res.setHeader("Content-Type", "text/plain; charset=utf-8");
        res.end("Internal Server Error");
      } else {
        res.end();
      }
    }
  });

  server.on("error", (err) => {
    console.error("[FleetFlow] HTTP server error:", err);
    process.exit(1);
  });

  const io = new SocketIOServer(server, {
    path: "/socket.io",
    cors: {
      origin: true,
      credentials: true,
    },
  });

  io.use(async (socket, nextErr) => {
    try {
      const cookies = parseCookieHeader(socket.handshake.headers.cookie);
      const token =
        cookies[cookieName] ||
        (typeof socket.handshake.auth?.token === "string" ? socket.handshake.auth.token : "");

      if (!token) {
        return nextErr(new Error("Authentication required"));
      }

      const { payload } = await jwtVerify(token, getSecretKey(), {
        algorithms: ["HS256"],
      });

      socket.data.userId = String(payload.userId);
      socket.data.role = String(payload.role);
      socket.data.name = String(payload.name || "");
      return nextErr();
    } catch {
      return nextErr(new Error("Invalid or expired session"));
    }
  });

  io.on("connection", (socket) => {
    const userId = socket.data.userId as string;
    const role = socket.data.role as string;

    socket.join(`user:${userId}`);
    socket.join(`role:${role}`);

    socket.emit("connection:ready", {
      connected: true,
      simulationRunning: Boolean(g.__simRunning),
      simulationEnabled: process.env.ENABLE_GPS_SIMULATION !== "false",
    });

    socket.on("shipment:subscribe", (shipmentId: string) => {
      if (typeof shipmentId === "string" && shipmentId.length > 0 && shipmentId.length < 100) {
        socket.join(`shipment:${shipmentId}`);
      }
    });

    socket.on("shipment:unsubscribe", (shipmentId: string) => {
      if (typeof shipmentId === "string") {
        socket.leave(`shipment:${shipmentId}`);
      }
    });

    socket.on("disconnect", () => {
      // Handled automatically by Socket.IO
    });
  });

  g.__io = io;

  server.listen(port, hostname, () => {
    console.log(`> FleetFlow ready on http://${hostname}:${port} (${dev ? "development" : "production"})`);
    console.log(`> Socket.IO real-time hub attached on /socket.io`);
    if (!process.env.REDIS_URL) {
      console.log("> Redis URL not configured: using in-memory cache fallback");
    }
  });

  const shutdown = () => {
    stopSimulation();
    server.close(() => {
      prisma.$disconnect().finally(() => process.exit(0));
    });
  };
  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);
}

main().catch((err) => {
  console.error("Failed to start FleetFlow server:", err);
  process.exit(1);
});
