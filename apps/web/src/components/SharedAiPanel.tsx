"use client";

import React, { useEffect, useRef, useState } from "react";
import type { AiMessage } from "@livesplit/shared";
import { api, ApiError } from "@/lib/api";

interface SharedAiPanelProps {
  roomId: string;
  messages: AiMessage[];
  isHost: boolean;
  isActiveParticipant: boolean;
  hostToken: string | null;
  sessionToken: string | null;
}

const STARTER_PROMPTS = [
  "Summarize the pros and cons of remote work in 3 bullets.",
  "Brainstorm 5 weekend trip ideas on a budget.",
  "Explain how LiveSplit splits costs in 2 simple sentences.",
];

export function SharedAiPanel({
  roomId,
  messages,
  isHost,
  isActiveParticipant,
  hostToken,
  sessionToken,
}: SharedAiPanelProps) {
  const [prompt, setPrompt] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lockedBy402, setLockedBy402] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const isLocked = !isHost && (!isActiveParticipant || lockedBy402);

  useEffect(() => {
    if (isActiveParticipant) setLockedBy402(false);
  }, [isActiveParticipant]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  async function submitPrompt(text: string) {
    const clean = text.trim();
    if (!clean || sending || isLocked) return;

    setError(null);
    setSending(true);
    setPrompt("");
    try {
      await api.sendAiPrompt(roomId, clean, {
        hostToken: hostToken ?? undefined,
        sessionToken: sessionToken ?? undefined,
      });
    } catch (err) {
      if (err instanceof ApiError && err.status === 402) {
        setLockedBy402(true);
        setError("You need to be an active member of this room to use the AI chat.");
      } else {
        setError(
          err instanceof ApiError ? err.message : (err as Error).message
        );
      }
    } finally {
      setSending(false);
    }
  }

  function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    void submitPrompt(prompt);
  }

  return (
    <div className="card">
      <div className="bar" style={{ justifyContent: "space-between" }}>
        <div>
          <h3 style={{ margin: 0 }}>Shared AI chat (Gemini)</h3>
          <small className="mut">
            Everyone in the room sees prompts and replies live
          </small>
        </div>
        <span className={`badge ${isLocked ? "err" : "ok"}`}>
          {isLocked ? "Locked" : "Active"}
        </span>
      </div>

      <div className="chat-feed">
        {messages.length === 0 ? (
          <div style={{ textAlign: "center", padding: "24px 8px" }}>
            <b style={{ display: "block", marginBottom: 6 }}>
              Ask Gemini anything together
            </b>
            <p className="mut" style={{ fontSize: 13, marginBottom: 16 }}>
              Messages sync in real time. When you leave, billing stops and chat locks automatically.
            </p>
            {!isLocked && (
              <div className="chips" style={{ justifyContent: "center" }}>
                {STARTER_PROMPTS.map((sample) => (
                  <button
                    key={sample}
                    type="button"
                    className="chip"
                    onClick={() => void submitPrompt(sample)}
                  >
                    {sample}
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : (
          messages.map((msg) => {
            const isAi = msg.role === "assistant";
            return (
              <div key={msg.id} className={`msg ${isAi ? "ai" : "user"}`}>
                <div className="sender">{msg.senderName}</div>
                <div>{msg.content}</div>
              </div>
            );
          })
        )}
        {sending && (
          <small className="mut" style={{ paddingLeft: 4 }}>
            Gemini is thinking…
          </small>
        )}
        <div ref={bottomRef} />
      </div>

      {error && !isLocked && (
        <div className="err-banner" style={{ marginBottom: 12 }}>
          {error}
        </div>
      )}

      <div className="chat-input-wrap">
        <form onSubmit={handleFormSubmit} className="bar">
          <input
            className="f"
            style={{ flex: 1 }}
            disabled={isLocked || sending}
            maxLength={2000}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder={
              isLocked
                ? "You left the room — chat is locked"
                : "Ask Gemini anything…"
            }
          />
          <button
            type="submit"
            className="pill blue sm"
            disabled={isLocked || sending || !prompt.trim()}
          >
            Send
          </button>
        </form>

        {isLocked && (
          <div className="lock-cover">
            Billing stopped — AI chat is locked. Rejoin the room to continue.
          </div>
        )}
      </div>
    </div>
  );
}
