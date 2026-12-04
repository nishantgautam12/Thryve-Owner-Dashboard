import { createHmac } from "node:crypto";
import type { Server as HttpServer } from "node:http";
import { Server, type Socket } from "socket.io";
import { AppError } from "../../common/errors/app-error.js";
import { requireActiveSalonMembership } from "../../common/authorization/salon-authorization.js";
import { AuthService, type AuthConfiguration } from "../auth/auth.service.js";
import { BarberProfileModel } from "../barbers/barber-profile.model.js";
import { VisitModel } from "../visits/visit.model.js";
import { MonitorService } from "../monitor/monitor.service.js";
import { QueueService } from "../queue/queue.service.js";
import { EventBus, type DomainEvent } from "./event-publisher.js";

type SocketCredentials = {
  accessToken?: string;
  salonId?: string;
  trackingToken?: string;
  monitorToken?: string;
};

export function attachRealtimeServer(
  httpServer: HttpServer,
  configuration: AuthConfiguration,
  corsOrigins: string,
  eventBus: EventBus,
): Server {
  const allowedOrigins = corsOrigins.split(",").map((origin) => origin.trim()).filter(Boolean);
  const io = new Server(httpServer, {
    cors: { origin: allowedOrigins, credentials: true },
  });
  const auth = new AuthService(configuration);
  const queue = new QueueService(configuration.refreshSecret);
  const monitors = new MonitorService(configuration.refreshSecret, queue);

  io.use(async (socket, next) => {
    try {
      const credentials = socket.handshake.auth as SocketCredentials | undefined;
      if (!credentials || typeof credentials !== "object") throw new Error("Missing credentials");
      if (credentials.accessToken && credentials.salonId) {
        const principal = await auth.authenticateAccessToken(credentials.accessToken);
        const membership = await requireActiveSalonMembership(principal.userId, credentials.salonId);
        socket.data.identity = { type: "STAFF", userId: principal.userId, sessionId: principal.sessionId };
        socket.data.salonId = membership.salonId.toString();
        if (membership.role === "BARBER") {
          const profile = await BarberProfileModel.findOne({
            salonId: membership.salonId,
            userId: principal.userId,
            membershipId: membership._id,
          }).select("_id").exec();
          if (!profile) throw new AppError(403, "SALON_ROLE_FORBIDDEN", "Barber profile is unavailable");
          socket.data.barberProfileId = profile.id;
        }
        socket.data.accessToken = credentials.accessToken;
        return next();
      }
      if (credentials.monitorToken) {
        const salonId = await monitors.getSalonIdForToken(credentials.monitorToken);
        if (!salonId) throw new Error("Invalid monitor credentials");
        socket.data.identity = { type: "MONITOR", monitorToken: credentials.monitorToken };
        socket.data.salonId = salonId;
        return next();
      }
      if (credentials.trackingToken) {
        const hash = createHmac("sha256", configuration.refreshSecret)
          .update(credentials.trackingToken)
          .digest("hex");
        const visit = await VisitModel.findOne({ trackingTokenHash: hash })
          .select("_id salonId")
          .exec();
        if (!visit) throw new Error("Invalid tracking credentials");
        socket.data.identity = {
          type: "TRACKING",
          trackingToken: credentials.trackingToken,
          visitId: visit.id,
        };
        socket.data.salonId = visit.salonId.toString();
        socket.data.visitId = visit.id;
        return next();
      }
      throw new Error("Missing credentials");
    } catch {
      next(new Error("Realtime authentication failed"));
    }
  });

  io.on("connection", (socket) => {
    const salonId = String(socket.data.salonId);
    const identity = socket.data.identity as { type: string; userId?: string; visitId?: string };
    if (identity.type === "STAFF") {
      socket.join(`salon:${salonId}`);
      if (socket.data.barberProfileId) socket.join(`barber:${socket.data.barberProfileId}`);
    } else if (identity.type === "MONITOR") {
      socket.join(`monitor:${salonId}`);
    } else if (identity.type === "TRACKING" && identity.visitId) {
      socket.join(`tracking:${salonId}:${identity.visitId}`);
    }

    const validationTimer = setInterval(() => {
      void revalidateSocket(socket, auth, monitors, configuration.refreshSecret);
    }, 5_000);
    validationTimer.unref();
    socket.once("disconnect", () => clearInterval(validationTimer));
  });

  eventBus.attach((event) => publishEvent(io, event));
  return io;
}

async function revalidateSocket(
  socket: Socket,
  auth: AuthService,
  monitors: MonitorService,
  tokenSecret: string,
): Promise<void> {
  try {
    const identity = socket.data.identity as {
      type: string;
      userId?: string;
      monitorToken?: string;
      trackingToken?: string;
      visitId?: string;
    };
    if (identity.type === "STAFF") {
      await auth.authenticateAccessToken(String(socket.data.accessToken));
      await requireActiveSalonMembership(String(identity.userId), String(socket.data.salonId));
    } else if (identity.type === "MONITOR") {
      if (!identity.monitorToken || !(await monitors.getSalonIdForToken(identity.monitorToken))) {
        throw new Error("Monitor token revoked");
      }
    } else if (identity.type === "TRACKING") {
      if (!identity.trackingToken || !identity.visitId) throw new Error("Tracking token missing");
      const tokenHash = createHmac("sha256", tokenSecret).update(identity.trackingToken).digest("hex");
      if (!(await VisitModel.exists({ _id: identity.visitId, trackingTokenHash: tokenHash }))) {
        throw new Error("Tracking token revoked");
      }
    }
  } catch {
    socket.disconnect(true);
  }
}

function publishEvent(io: Server, event: DomainEvent): void {
  if (event.visibility === "PUBLIC_MONITOR") {
    io.to(`monitor:${event.salonId}`).emit(event.name, event);
    io.to(`salon:${event.salonId}`).emit(event.name, event);
    return;
  }
  if (event.visibility === "VISIT_TRACKING") {
    if (event.visitId) io.to(`tracking:${event.salonId}:${event.visitId}`).emit(event.name, event);
    return;
  }
  if (event.barberProfileId) {
    io.to(`salon:${event.salonId}`).except(`barber:${event.barberProfileId}`).emit(event.name, event);
    io.to(`barber:${event.barberProfileId}`).emit(event.name, event);
    return;
  }
  io.to(`salon:${event.salonId}`).emit(event.name, event);
}
