import { z } from "zod";
import {
  AuthenticatedUserSchema,
  ConversationDetailSchema,
  ConversationListSchema,
  ErrorResponseSchema,
  LiveStatusSchema,
  ReadinessSchema,
  type AuthenticatedUser,
  type ConversationDetail,
  type ConversationSummary,
  type LiveStatus,
  type Readiness,
} from "../schemas/api";

export interface HttpResponse<T> {
  ok: boolean;
  status: number;
  data: T | null;
  errorCode: string | null;
  errorMessage: string | null;
  aborted: boolean;
  timedOut: boolean;
  malformed: boolean;
}

interface RequestOptions {
  method?: "GET" | "POST";
  body?: unknown;
  signal?: AbortSignal;
  timeoutMs?: number;
  maxResponseBytes?: number;
}

/**
 * Endpoint-specific UTF-8 byte response limits derived from API v1.0.0 contract
 * and Python json.dumps serialization (PROD-FE-016):
 * - default (health, auth, chat errors): 64 KiB
 * - conversationList (<= 100 items, <= 80-char titles with Unicode/JSON escaping): 256 KiB
 * - conversationDetail (<= 200 messages x <= 4000 chars, covering Vietnamese UTF-8,
 *   JSON \uXXXX escapes, and supplementary Unicode surrogate pairs): 10 MiB
 */
export const RESPONSE_LIMITS = {
  default: 64 * 1024,
  conversationList: 256 * 1024,
  conversationDetail: 10 * 1024 * 1024,
} as const;

async function readBoundedUtf8Text(
  response: Response,
  maxBytes: number,
): Promise<{ text: string | null; tooLarge: boolean }> {
  const contentLengthHeader = response.headers.get("content-length");
  if (contentLengthHeader) {
    const parsedLen = Number(contentLengthHeader);
    if (Number.isFinite(parsedLen) && parsedLen > maxBytes) {
      try {
        await response.body?.cancel();
      } catch {
        // Ignore cancel errors
      }
      return { text: null, tooLarge: true };
    }
  }

  // Stream-bounded reading: stop and cancel reader immediately upon exceeding maxBytes
  if (response.body && typeof response.body.getReader === "function") {
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let totalBytes = 0;

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (!value) continue;
        totalBytes += value.byteLength;
        if (totalBytes > maxBytes) {
          await reader.cancel();
          return { text: null, tooLarge: true };
        }
        chunks.push(value);
      }
    } finally {
      try {
        reader.releaseLock();
      } catch {
        // Already released
      }
    }

    const merged = new Uint8Array(totalBytes);
    let offset = 0;
    for (const chunk of chunks) {
      merged.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return { text: new TextDecoder("utf-8").decode(merged), tooLarge: false };
  }

  // Fallback for environments where Response.body is unavailable: measure exact UTF-8 bytes
  const buf = await response.arrayBuffer();
  if (buf.byteLength > maxBytes) {
    return { text: null, tooLarge: true };
  }
  return { text: new TextDecoder("utf-8").decode(buf), tooLarge: false };
}

async function rawRequest<T>(
  path: string,
  schema: z.ZodType<T> | null,
  options: RequestOptions = {},
): Promise<HttpResponse<T>> {
  const timeoutMs = options.timeoutMs ?? 8000;
  const controller = new AbortController();
  let timedOut = false;

  const timer = window.setTimeout(() => {
    timedOut = true;
    controller.abort(new DOMException("Timeout", "TimeoutError"));
  }, timeoutMs);

  const onExternalAbort = () => {
    controller.abort(options.signal?.reason ?? new DOMException("Aborted", "AbortError"));
  };

  if (options.signal) {
    if (options.signal.aborted) {
      window.clearTimeout(timer);
      return {
        ok: false,
        status: 0,
        data: null,
        errorCode: "ABORTED",
        errorMessage: null,
        aborted: true,
        timedOut: false,
        malformed: false,
      };
    }
    options.signal.addEventListener("abort", onExternalAbort, { once: true });
  }

  try {
    const headers: Record<string, string> = {};
    let serializedBody: string | undefined;
    if (options.body !== undefined) {
      headers["Content-Type"] = "application/json";
      serializedBody = JSON.stringify(options.body);
    }

    const response = await fetch(path, {
      method: options.method ?? "GET",
      credentials: "same-origin",
      headers,
      body: serializedBody,
      signal: controller.signal,
    });

    if (response.status === 204) {
      return {
        ok: true,
        status: 204,
        data: null,
        errorCode: null,
        errorMessage: null,
        aborted: false,
        timedOut: false,
        malformed: false,
      };
    }

    let jsonBody: unknown = null;
    const contentType = response.headers.get("content-type") ?? "";
    const maxBytes = options.maxResponseBytes ?? RESPONSE_LIMITS.default;
    if (contentType.includes("application/json")) {
      try {
        const { text: rawText, tooLarge } = await readBoundedUtf8Text(response, maxBytes);
        if (tooLarge) {
          return {
            ok: false,
            status: response.status,
            data: null,
            errorCode: "RESPONSE_TOO_LARGE",
            errorMessage: "Phản hồi máy chủ vượt quá giới hạn dung lượng an toàn.",
            aborted: false,
            timedOut: false,
            malformed: true,
          };
        }
        jsonBody = rawText && rawText.length > 0 ? JSON.parse(rawText) : null;
      } catch {
        jsonBody = null;
      }
    }

    if (!response.ok) {
      const parsedError = ErrorResponseSchema.safeParse(jsonBody);
      // Readiness 503 returns Readiness payload instead of ErrorResponse
      if (schema && path === "/health/ready") {
        const parsedReady = schema.safeParse(jsonBody);
        if (parsedReady.success) {
          return {
            ok: false,
            status: response.status,
            data: parsedReady.data,
            errorCode: null,
            errorMessage: null,
            aborted: false,
            timedOut: false,
            malformed: false,
          };
        }
        return {
          ok: false,
          status: response.status,
          data: null,
          errorCode: "MALFORMED_RESPONSE",
          errorMessage: "Phản hồi trạng thái readiness không đúng hợp đồng.",
          aborted: false,
          timedOut: false,
          malformed: true,
        };
      }
      return {
        ok: false,
        status: response.status,
        data: null,
        errorCode: parsedError.success ? parsedError.data.error.code : null,
        errorMessage: parsedError.success ? parsedError.data.error.message : null,
        aborted: false,
        timedOut: false,
        malformed: !parsedError.success && jsonBody !== null,
      };
    }

    if (!schema) {
      return {
        ok: true,
        status: response.status,
        data: jsonBody as T,
        errorCode: null,
        errorMessage: null,
        aborted: false,
        timedOut: false,
        malformed: false,
      };
    }

    const validated = schema.safeParse(jsonBody);
    if (!validated.success) {
      return {
        ok: false,
        status: response.status,
        data: null,
        errorCode: "MALFORMED_RESPONSE",
        errorMessage: "Phản hồi máy chủ không khớp hợp đồng API v1.0.0.",
        aborted: false,
        timedOut: false,
        malformed: true,
      };
    }

    return {
      ok: true,
      status: response.status,
      data: validated.data,
      errorCode: null,
      errorMessage: null,
      aborted: false,
      timedOut: false,
      malformed: false,
    };
  } catch {
    const aborted = !timedOut && Boolean(options.signal?.aborted);
    return {
      ok: false,
      status: 0,
      data: null,
      errorCode: timedOut ? "TIMEOUT" : aborted ? "ABORTED" : "NETWORK_ERROR",
      errorMessage: timedOut
        ? "Yêu cầu hết thời gian chờ. Bạn có thể thử lại."
        : aborted
          ? null
          : "Không thể kết nối tới máy chủ. Vui lòng kiểm tra kết nối và thử lại.",
      aborted,
      timedOut,
      malformed: false,
    };
  } finally {
    window.clearTimeout(timer);
    options.signal?.removeEventListener("abort", onExternalAbort);
  }
}

export const SUPPORTED_CHAT_CONTRACT_VERSION = "1.0.0" as const;
export const LEGAL_ANSWER_CONTRACT_APPROVED = false as const;

export const apiClient = {
  getHealthLive(signal?: AbortSignal): Promise<HttpResponse<LiveStatus>> {
    return rawRequest("/health/live", LiveStatusSchema, { signal, timeoutMs: 5000 });
  },

  getHealthReady(signal?: AbortSignal): Promise<HttpResponse<Readiness>> {
    return rawRequest("/health/ready", ReadinessSchema, { signal, timeoutMs: 5000 });
  },

  getSession(signal?: AbortSignal): Promise<HttpResponse<AuthenticatedUser>> {
    return rawRequest("/api/v1/auth/session", AuthenticatedUserSchema, { signal, timeoutMs: 6000 });
  },

  login(username: string, password: string, signal?: AbortSignal): Promise<HttpResponse<AuthenticatedUser>> {
    return rawRequest("/api/v1/auth/login", AuthenticatedUserSchema, {
      method: "POST",
      body: { username, password },
      signal,
      timeoutMs: 8000,
    });
  },

  logout(signal?: AbortSignal): Promise<HttpResponse<null>> {
    return rawRequest("/api/v1/auth/logout", null, {
      method: "POST",
      body: {},
      signal,
      timeoutMs: 8000,
    });
  },

  async listConversations(signal?: AbortSignal): Promise<HttpResponse<ConversationSummary[]>> {
    const res = await rawRequest("/api/v1/conversations", ConversationListSchema, {
      signal,
      timeoutMs: 8000,
      maxResponseBytes: RESPONSE_LIMITS.conversationList,
    });
    return {
      ...res,
      data: res.data ? res.data.conversations : null,
    };
  },

  createConversation(title: string, signal?: AbortSignal): Promise<HttpResponse<ConversationDetail>> {
    return rawRequest("/api/v1/conversations", ConversationDetailSchema, {
      method: "POST",
      body: { title },
      signal,
      timeoutMs: 8000,
      maxResponseBytes: RESPONSE_LIMITS.conversationDetail,
    });
  },

  getConversation(conversationId: string, signal?: AbortSignal): Promise<HttpResponse<ConversationDetail>> {
    return rawRequest(`/api/v1/conversations/${encodeURIComponent(conversationId)}`, ConversationDetailSchema, {
      signal,
      timeoutMs: 8000,
      maxResponseBytes: RESPONSE_LIMITS.conversationDetail,
    });
  },

  /**
   * POST /api/v1/chat — API v1.0.0 contract strictly persists the user message and returns
   * HTTP 503 LEGAL_ANSWER_BLOCKED. Under API v1.0.0 (LEGAL_ANSWER_CONTRACT_APPROVED = false),
   * ANY unexpected HTTP 2xx response is rejected fail-closed regardless of /health/ready
   * public_answer status (PROD-FE-007).
   */
  async sendChat(
    payload: { conversation_id: string; message_id: string; message: string },
    options: { signal?: AbortSignal; publicAnswerAuthorized?: boolean } = {},
  ): Promise<HttpResponse<unknown>> {
    const res = await rawRequest<unknown>("/api/v1/chat", null, {
      method: "POST",
      body: payload,
      signal: options.signal,
      timeoutMs: 15000,
    });

    // PROD-FE-007: Reject ANY unexpected HTTP 2xx chat response under API v1.0.0
    // regardless of readiness public_answer value (blocked OR ready).
    if (res.ok && !LEGAL_ANSWER_CONTRACT_APPROVED) {
      return {
        ok: false,
        status: res.status,
        data: null,
        errorCode: "UNEXPECTED_CHAT_CONTRACT",
        errorMessage:
          "Phản hồi ngoài hợp đồng API v1.0.0 hiện hành (chưa có hợp đồng phát hành trả lời pháp lý); nội dung bị chặn hiển thị.",
        aborted: false,
        timedOut: false,
        malformed: true,
      };
    }

    return res;
  },
};
