export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface AiCompleteInput {
  roomTitle: string;
  messages: Array<{
    role: "user" | "assistant";
    senderName: string;
    content: string;
  }>;
}

export interface AiCompletionProvider {
  complete(input: AiCompleteInput): Promise<string>;
}

interface OpenAiChatResponse {
  choices?: Array<{
    message?: {
      content?: string;
    };
  }>;
  error?: {
    message?: string;
  };
}

interface VertexGenerateContentResponse {
  candidates?: Array<{
    content?: {
      parts?: Array<{
        text?: string;
      }>;
    };
  }>;
  error?: {
    message?: string;
  };
}

export class AiService implements AiCompletionProvider {
  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly model: string;

  constructor(options?: {
    apiKey?: string;
    baseUrl?: string;
    model?: string;
  }) {
    this.apiKey = (
      options?.apiKey ??
      process.env.LLM_API_KEY ??
      process.env.GEMINI_API_KEY ??
      ""
    ).trim();

    this.baseUrl = (
      options?.baseUrl ??
      process.env.LLM_BASE_URL ??
      "https://generativelanguage.googleapis.com/v1beta/openai"
    )
      .trim()
      .replace(/\/$/, "");

    this.model = (
      options?.model ??
      process.env.LLM_MODEL ??
      "gemini-2.5-flash"
    ).trim();
  }

  private isVertexExpressKey(): boolean {
    return (
      this.apiKey.startsWith("AQ.") ||
      this.baseUrl.includes("aiplatform.googleapis.com")
    );
  }

  async complete(input: AiCompleteInput): Promise<string> {
    if (!this.apiKey || this.apiKey === "your_llm_api_key_here") {
      throw new Error(
        "Gemini API key is not configured. Set LLM_API_KEY (or GEMINI_API_KEY) in .env."
      );
    }

    const systemPrompt = `You are Gemini AI inside a LiveSplit Shared AI Compute Room titled "${input.roomTitle}". Multiple participants are collaboratively sharing this live pay-per-use session via Nervos Fiber Network micropayments. Give clear, concise, high-signal answers.`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 25_000);

    try {
      if (this.isVertexExpressKey()) {
        return await this.completeVertexExpress(
          systemPrompt,
          input.messages,
          controller.signal
        );
      }

      const chatMessages: ChatMessage[] = [
        { role: "system", content: systemPrompt },
        ...input.messages.map((m) => ({
          role: m.role,
          content:
            m.role === "user" ? `[${m.senderName}]: ${m.content}` : m.content,
        })),
      ];

      const res = await fetch(`${this.baseUrl}/chat/completions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${this.apiKey}`,
        },
        signal: controller.signal,
        body: JSON.stringify({
          model: this.model,
          messages: chatMessages,
          temperature: 0.7,
        }),
      });

      const payload = (await res.json().catch(() => ({}))) as OpenAiChatResponse;

      if (!res.ok) {
        const msg = payload?.error?.message ?? `HTTP ${res.status}`;
        throw new Error(`Gemini API error: ${msg}`);
      }

      const content = payload.choices?.[0]?.message?.content?.trim();
      if (!content) {
        throw new Error("Gemini API returned an empty response.");
      }
      return content;
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") {
        throw new Error("Gemini API request timed out after 25s.");
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }

  private async completeVertexExpress(
    systemPrompt: string,
    messages: AiCompleteInput["messages"],
    signal: AbortSignal
  ): Promise<string> {
    const contents: Array<{ role: "user" | "model"; parts: Array<{ text: string }> }> = [];
    for (const m of messages) {
      const role: "user" | "model" = m.role === "assistant" ? "model" : "user";
      const text =
        m.role === "user" ? `[${m.senderName}]: ${m.content}` : m.content;
      const last = contents[contents.length - 1];
      if (last && last.role === role) {
        last.parts.push({ text });
      } else {
        contents.push({ role, parts: [{ text }] });
      }
    }

    const endpoint = `https://aiplatform.googleapis.com/v1/publishers/google/models/${encodeURIComponent(this.model)}:generateContent`;

    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": this.apiKey,
      },
      signal,
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: systemPrompt }],
        },
        contents,
        generationConfig: {
          temperature: 0.7,
        },
      }),
    });

    const payload = (await res
      .json()
      .catch(() => ({}))) as VertexGenerateContentResponse;

    if (!res.ok) {
      const msg = payload?.error?.message ?? `HTTP ${res.status}`;
      throw new Error(`Gemini API error: ${msg}`);
    }

    const parts = payload.candidates?.[0]?.content?.parts ?? [];
    const content = parts
      .map((p) => p.text ?? "")
      .join("")
      .trim();

    if (!content) {
      throw new Error("Gemini API returned an empty response.");
    }
    return content;
  }
}
