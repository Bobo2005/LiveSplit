import type http from "node:http";
import { WebSocket, WebSocketServer } from "ws";
import {
  calculateLiveSplit,
  toLiveSplitSnapshot,
  type WsClientEvent,
  type WsServerEvent,
} from "@livesplit/shared";
import type { AppContext } from "../context.js";
import { toPublicParticipant, toPublicRoom } from "../db/index.js";

interface ClientConn {
  socket: WebSocket;
  roomId: string;
  role: "host" | "participant" | "viewer";
  participantId: string | null;
}

export class WsHub {
  private readonly wss: WebSocketServer;
  private readonly roomSockets = new Map<string, Set<ClientConn>>();
  private readonly participantSockets = new Map<string, Set<ClientConn>>();

  constructor(
    server: http.Server,
    private readonly ctx: AppContext
  ) {
    this.wss = new WebSocketServer({ server, path: "/ws" });
    this.wss.on("connection", (socket, req) => this.handleConnection(socket, req));
  }

  private handleConnection(socket: WebSocket, req: http.IncomingMessage): void {
    const url = new URL(req.url ?? "/ws", "http://localhost");
    const roomId = url.searchParams.get("roomId")?.trim();
    const token = url.searchParams.get("token")?.trim() ?? null;

    if (!roomId) {
      socket.close(4000, "Missing roomId query parameter");
      return;
    }

    const room = this.ctx.rooms.findById(roomId);
    if (!room) {
      socket.close(4004, "Room not found");
      return;
    }

    let role: "host" | "participant" | "viewer" = "viewer";
    let participantId: string | null = null;
    let isActiveParticipant = false;

    if (token && token === room.hostToken) {
      role = "host";
    } else if (token) {
      const p = this.ctx.participants.findBySessionToken(room.id, token);
      if (p) {
        role = "participant";
        participantId = p.id;
        isActiveParticipant = p.status === "paying" || p.status === "grace_warning";
      }
    }

    const conn: ClientConn = { socket, roomId: room.id, role, participantId };
    this.registerConn(conn);

    // Send immediate room_snapshot
    const includeGated = role === "host" || isActiveParticipant;
    const allParticipants = this.ctx.participants.findAllByRoom(room.id).map((p) => {
      const totals = this.ctx.ticks.getParticipantTotals(p.id);
      return toPublicParticipant({
        ...p,
        totalPaidShannons: totals.totalPaidShannons,
        settledTicksCount: totals.settledTicksCount,
      });
    });

    const activeCount = allParticipants.filter(
      (p) => p.status === "paying" || p.status === "grace_warning"
    ).length;

    const liveSplit = toLiveSplitSnapshot(
      calculateLiveSplit({
        ratePerMinShannons: room.ratePerMinShannons,
        activeParticipants: activeCount,
        includeHostInSplit: room.includeHostInSplit,
      })
    );

    const snapshot: WsServerEvent = {
      type: "room_snapshot",
      room: toPublicRoom(room, includeGated),
      participants: allParticipants,
      liveSplit,
      totals: this.ctx.ticks.getRoomTotals(room.id),
      recentTicks: this.ctx.ticks.listByRoom(room.id, 50),
      aiMessages:
        room.roomType === "shared_ai"
          ? this.ctx.aiMessages.listByRoom(room.id)
          : [],
      gatedResource: includeGated
        ? {
            resourceUrl: room.resourceUrl,
            resourceNotes: room.resourceNotes,
          }
        : null,
    };

    this.safeSend(socket, snapshot);

    socket.on("message", (raw) => {
      try {
        const parsed = JSON.parse(raw.toString()) as Partial<WsClientEvent>;
        if (parsed.type === "heartbeat" && conn.participantId) {
          this.ctx.participants.updateHeartbeat(conn.participantId, Date.now());
        }
      } catch {
        // Ignore malformed frames
      }
    });

    socket.on("close", () => this.unregisterConn(conn));
    socket.on("error", () => this.unregisterConn(conn));
  }

  private registerConn(conn: ClientConn): void {
    let roomSet = this.roomSockets.get(conn.roomId);
    if (!roomSet) {
      roomSet = new Set();
      this.roomSockets.set(conn.roomId, roomSet);
    }
    roomSet.add(conn);

    if (conn.participantId) {
      let pSet = this.participantSockets.get(conn.participantId);
      if (!pSet) {
        pSet = new Set();
        this.participantSockets.set(conn.participantId, pSet);
      }
      pSet.add(conn);
    }
  }

  private unregisterConn(conn: ClientConn): void {
    const roomSet = this.roomSockets.get(conn.roomId);
    if (roomSet) {
      roomSet.delete(conn);
      if (roomSet.size === 0) {
        this.roomSockets.delete(conn.roomId);
      }
    }

    if (conn.participantId) {
      const pSet = this.participantSockets.get(conn.participantId);
      if (pSet) {
        pSet.delete(conn);
        if (pSet.size === 0) {
          this.participantSockets.delete(conn.participantId);
        }
      }
    }
  }

  private safeSend(socket: WebSocket, event: WsServerEvent): void {
    if (socket.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify(event));
    }
  }

  broadcastToRoom(roomId: string, event: WsServerEvent): void {
    const roomSet = this.roomSockets.get(roomId);
    if (!roomSet || roomSet.size === 0) return;
    const payload = JSON.stringify(event);
    for (const conn of roomSet) {
      if (conn.socket.readyState === WebSocket.OPEN) {
        conn.socket.send(payload);
      }
    }
  }

  sendToParticipant(participantId: string, event: WsServerEvent): void {
    const pSet = this.participantSockets.get(participantId);
    if (!pSet || pSet.size === 0) return;
    const payload = JSON.stringify(event);
    for (const conn of pSet) {
      if (conn.socket.readyState === WebSocket.OPEN) {
        conn.socket.send(payload);
      }
    }
  }

  close(): void {
    this.wss.close();
  }
}
