import { afterEach, describe, expect, it, vi } from "vitest";
import { apiClient, RESPONSE_LIMITS } from "../src/services/apiClient";

const CONV_ID = "11111111-1111-4111-8111-111111111111";

function makeConversationPayload(messageText: string, count: number) {
  const messages = Array.from({ length: count }, (_, idx) => ({
    role: "user" as const,
    message_id: `22222222-2222-4222-8222-${String(idx).padStart(12, "0")}`,
    text: messageText,
    created_at: 1700000000 + idx,
  }));
  return {
    id: CONV_ID,
    title: "Hội thoại kiểm thử giới hạn dung lượng",
    created_at: 1700000000,
    updated_at: 1700000200,
    messages,
  };
}

describe("PROD-FE-016 Endpoint-Specific UTF-8 Response Limits & Bounded Streaming", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("Case A: accepts legitimate 200-message maximum-sized ASCII conversation (~820 KB)", async () => {
    const payload = makeConversationPayload("A".repeat(4000), 200);
    const json = JSON.stringify(payload);
    const byteLen = new TextEncoder().encode(json).byteLength;
    expect(byteLen).toBeGreaterThan(800_000);

    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(json, {
        status: 200,
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Content-Length": String(byteLen),
        },
      }),
    );

    const res = await apiClient.getConversation(CONV_ID);
    expect(res.ok).toBe(true);
    expect(res.data?.messages.length).toBe(200);
  });

  it("Case B: accepts legitimate 200-message maximum-sized Vietnamese UTF-8 conversation", async () => {
    // 4000 Vietnamese multi-byte characters (~2.4 MB UTF-8 JSON for 200 messages)
    const vnUnit = "Đường bộ Việt Nam — Nghị định 168/2024/NĐ-CP xử phạt vi phạm hành chính. ";
    const vn4000 = vnUnit.repeat(Math.ceil(4000 / vnUnit.length)).slice(0, 4000);
    expect(vn4000.length).toBe(4000);

    const payload = makeConversationPayload(vn4000, 200);
    const json = JSON.stringify(payload);
    const byteLen = new TextEncoder().encode(json).byteLength;
    expect(byteLen).toBeGreaterThan(1_000_000);

    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(json, {
        status: 200,
        headers: { "Content-Type": "application/json; charset=utf-8" },
      }),
    );

    const res = await apiClient.getConversation(CONV_ID);
    expect(res.ok).toBe(true);
    expect(res.data?.messages.length).toBe(200);
    expect(res.data?.messages[0]?.text.length).toBe(4000);
  });

  it("Case C: accepts escaped characters and supplementary Unicode (surrogate pairs) up to 4000 chars", async () => {
    // Mix JSON-escaped quotes/backslashes/newlines and 4-byte UTF-8 emoji
    const unit = '\\"\\n🚦🚗 ';
    const text = unit.repeat(Math.ceil(4000 / unit.length)).slice(0, 4000);
    const payload = makeConversationPayload(text, 50);
    const json = JSON.stringify(payload);

    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(json, {
        status: 200,
        headers: { "Content-Type": "application/json; charset=utf-8" },
      }),
    );

    const res = await apiClient.getConversation(CONV_ID);
    expect(res.ok).toBe(true);
    expect(res.data?.messages.length).toBe(50);
  });

  it("Case D: rejects oversized response WITH Content-Length header", async () => {
    const oversizedLen = RESPONSE_LIMITS.default + 1024;
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response("{}", {
        status: 200,
        headers: {
          "Content-Type": "application/json",
          "Content-Length": String(oversizedLen),
        },
      }),
    );

    const res = await apiClient.getHealthLive();
    expect(res.ok).toBe(false);
    expect(res.errorCode).toBe("RESPONSE_TOO_LARGE");
  });

  it("Case E: rejects oversized UTF-8 response WITHOUT Content-Length (measuring real UTF-8 bytes, not string.length)", async () => {
    // 25,000 accented chars => string.length = 25,000 (< 65,536),
    // but UTF-8 byte length is ~75,000 bytes (> RESPONSE_LIMITS.default = 65,536)!
    const vnMultiByte = "ệ".repeat(25_000);
    const json = JSON.stringify({ status: vnMultiByte });
    expect(json.length).toBeLessThan(RESPONSE_LIMITS.default);
    expect(new TextEncoder().encode(json).byteLength).toBeGreaterThan(RESPONSE_LIMITS.default);

    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(json, {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );

    const res = await apiClient.getHealthLive();
    expect(res.ok).toBe(false);
    expect(res.errorCode).toBe("RESPONSE_TOO_LARGE");
  });

  it("Case F: cancels ReadableStream early upon exceeding limit without buffering remaining chunks", async () => {
    let chunksPulled = 0;
    let streamCancelled = false;
    const chunkSize = 20 * 1024; // 20 KiB per chunk; default limit is 64 KiB -> should stop at chunk 4

    const stream = new ReadableStream<Uint8Array>({
      pull(controller) {
        chunksPulled += 1;
        if (chunksPulled > 20) {
          controller.close();
          return;
        }
        controller.enqueue(new Uint8Array(chunkSize).fill(65));
      },
      cancel() {
        streamCancelled = true;
      },
    });

    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(stream, {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );

    const res = await apiClient.getHealthLive();
    expect(res.ok).toBe(false);
    expect(res.errorCode).toBe("RESPONSE_TOO_LARGE");
    expect(streamCancelled).toBe(true);
    expect(chunksPulled).toBeLessThanOrEqual(5);
  });

  it("Case G: accepts ordinary small conversation histories", async () => {
    const payload = makeConversationPayload("Xe máy vượt đèn đỏ phạt bao nhiêu?", 3);
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify(payload), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );

    const res = await apiClient.getConversation(CONV_ID);
    expect(res.ok).toBe(true);
    expect(res.data?.messages.length).toBe(3);
  });
});
