"use client";

import { useEffect, useRef, useState } from "react";
import type {
  AiMessage,
  GatedResource,
  LiveSplitSnapshot,
  Participant,
  PaymentTick,
  Room,
  RoomTotals,
  WsServerEvent,
} from "@livesplit/shared";
import { WS_URL } from "./api";

export interface RoomLiveState {
  room: Room | null;
  participants: Participant[];
  liveSplit: LiveSplitSnapshot | null;
  totals: RoomTotals;
  recentTicks: PaymentTick[];
  aiMessages: AiMessage[];
  gatedResource: GatedResource | null;
  lastSettledTick: PaymentTick | null;
  endedReceiptUrl: string | null;
}

interface UseRoomSocketOptions {
  roomId: string;
  token: string | null;
  role: "host" | "participant" | "viewer";
  sendHeartbeat?: boolean;
  onEvent?: (event: WsServerEvent) => void;
}

export function useRoomSocket({
  roomId,
  token,
  role,
  sendHeartbeat = false,
  onEvent,
}: UseRoomSocketOptions) {
  const [connected, setConnected] = useState(false);
  const [state, setState] = useState<RoomLiveState>({
    room: null,
    participants: [],
    liveSplit: null,
    totals: { totalSettledShannons: 0, settledTicksCount: 0, failedTicksCount: 0 },
    recentTicks: [],
    aiMessages: [],
    gatedResource: null,
    lastSettledTick: null,
    endedReceiptUrl: null,
  });

  const onEventRef = useRef(onEvent);
  onEventRef.current = onEvent;

  useEffect(() => {
    if (!roomId) return;

    let ws: WebSocket | null = null;
    let heartbeatTimer: ReturnType<typeof setInterval> | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let closedByCleanup = false;
    let attempt = 0;

    function connect() {
      const params = new URLSearchParams({ roomId, role });
      if (token) params.set("token", token);

      ws = new WebSocket(`${WS_URL}?${params.toString()}`);

      ws.onopen = () => {
        attempt = 0;
        setConnected(true);
        if (sendHeartbeat) {
          ws?.send(JSON.stringify({ type: "heartbeat", timestamp: Date.now() }));
          heartbeatTimer = setInterval(() => {
            if (ws?.readyState === WebSocket.OPEN) {
              ws.send(JSON.stringify({ type: "heartbeat", timestamp: Date.now() }));
            }
          }, 3_000);
        }
      };

      ws.onmessage = (evt) => {
        try {
          const event = JSON.parse(String(evt.data)) as WsServerEvent;
          onEventRef.current?.(event);

          setState((prev) => {
            switch (event.type) {
              case "room_snapshot":
                return {
                  room: event.room,
                  participants: event.participants,
                  liveSplit: event.liveSplit,
                  totals: event.totals,
                  recentTicks: event.recentTicks,
                  aiMessages: event.aiMessages,
                  gatedResource: event.gatedResource,
                  lastSettledTick: prev.lastSettledTick,
                  endedReceiptUrl:
                    event.room.status === "ended" ? `/receipt/${event.room.id}` : null,
                };

              case "participant_joined": {
                const exists = prev.participants.some(
                  (p) => p.id === event.participant.id
                );
                return {
                  ...prev,
                  participants: exists
                    ? prev.participants.map((p) =>
                        p.id === event.participant.id ? event.participant : p
                      )
                    : [...prev.participants, event.participant],
                  liveSplit: event.liveSplit,
                };
              }

              case "participant_updated":
                return {
                  ...prev,
                  participants: prev.participants.map((p) =>
                    p.id === event.participant.id
                      ? { ...p, ...event.participant }
                      : p
                  ),
                  liveSplit: event.liveSplit,
                };

              case "participant_left":
                return {
                  ...prev,
                  participants: prev.participants.map((p) =>
                    p.id === event.participantId
                      ? { ...p, status: "left", leftAt: Date.now() }
                      : p
                  ),
                  liveSplit: event.liveSplit,
                };

              case "settings_updated":
                return {
                  ...prev,
                  room: prev.room
                    ? { ...prev.room, includeHostInSplit: event.includeHostInSplit }
                    : prev.room,
                  liveSplit: event.liveSplit,
                };

              case "tick_settled":
                return {
                  ...prev,
                  totals: event.totals,
                  liveSplit: event.liveSplit,
                  lastSettledTick: event.tick,
                  recentTicks: [...prev.recentTicks.slice(-49), event.tick],
                  participants: prev.participants.map((p) =>
                    p.id === event.tick.participantId
                      ? {
                          ...p,
                          totalPaidShannons:
                            (p.totalPaidShannons ?? 0) + event.tick.amountShannons,
                          settledTicksCount: (p.settledTicksCount ?? 0) + 1,
                        }
                      : p
                  ),
                };

              case "ai_message": {
                const dup = prev.aiMessages.some((m) => m.id === event.message.id);
                return dup
                  ? prev
                  : { ...prev, aiMessages: [...prev.aiMessages, event.message] };
              }

              case "room_ended":
                return {
                  ...prev,
                  room: prev.room
                    ? { ...prev.room, status: "ended", endedAt: Date.now() }
                    : prev.room,
                  totals: event.totals,
                  endedReceiptUrl: event.receiptUrl,
                };

              default:
                return prev;
            }
          });
        } catch {
          // Ignore malformed WS payloads
        }
      };

      ws.onclose = () => {
        setConnected(false);
        if (heartbeatTimer) {
          clearInterval(heartbeatTimer);
          heartbeatTimer = null;
        }
        if (!closedByCleanup) {
          const delay = Math.min(1000 * 2 ** attempt, 8000);
          attempt += 1;
          reconnectTimer = setTimeout(connect, delay);
        }
      };
    }

    connect();

    return () => {
      closedByCleanup = true;
      if (heartbeatTimer) clearInterval(heartbeatTimer);
      if (reconnectTimer) clearTimeout(reconnectTimer);
      ws?.close();
    };
  }, [roomId, token, role, sendHeartbeat]);

  return { connected, state };
}
