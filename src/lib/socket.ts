import type { Server as SocketIOServer } from "socket.io";

const globalForSocket = globalThis as unknown as {
  __io?: SocketIOServer;
  __simRunning?: boolean;
};

export function getIO(): SocketIOServer | null {
  return globalForSocket.__io ?? null;
}

export function emitSocketEvent(event: string, payload: unknown, room?: string) {
  const io = getIO();
  if (!io) return;
  if (room) {
    io.to(room).emit(event, payload);
  } else {
    io.emit(event, payload);
  }
}

export function emitUserNotification(userId: string, notification: unknown) {
  emitSocketEvent("notification:new", notification, `user:${userId}`);
}

export function emitShipmentUpdate(shipmentId: string, payload: unknown) {
  emitSocketEvent("shipment:updated", payload);
  emitSocketEvent("shipment:tracking", payload, `shipment:${shipmentId}`);
}

export function getSocketStatus() {
  const io = getIO();
  return {
    available: Boolean(io),
    connectedClients: io ? io.engine.clientsCount : 0,
    simulationEnabled: process.env.ENABLE_GPS_SIMULATION !== "false",
    simulationRunning: Boolean(globalForSocket.__simRunning),
  };
}
