import { describe, expect, it, vi } from "vitest";
import {
  AuthenticatedUserSchema,
  ConversationDetailSchema,
  ConversationListSchema,
  LegalCitationSchema,
  LocalRetrievalResponseSchema,
  ReadinessSchema,
} from "../src/schemas/api";
import { apiClient } from "../src/services/apiClient";
import { isSafeCitationUrl, isValidCalendarDate, normalizeConversationTitle } from "../src/utils/validators";

describe("Validators (PROD-FE-006)", () => {
  it("rejects impossible calendar dates like 2026-99-99 and 2025-02-29", () => {
    expect(isValidCalendarDate("2026-99-99")).toBe(false);
    expect(isValidCalendarDate("2025-02-29")).toBe(false);
    expect(isValidCalendarDate("2024-02-29")).toBe(true);
    expect(isValidCalendarDate("2025-01-01")).toBe(true);
  });

  it("enforces strict HTTPS citation URL rules", () => {
    expect(isSafeCitationUrl("https://vbpl.vn/TW/Pages/vbpq-toanvan.aspx?ItemID=168889")).toBe(true);
    expect(isSafeCitationUrl("javascript:alert(1)")).toBe(false);
    expect(isSafeCitationUrl("data:text/html,<script>alert(1)</script>")).toBe(false);
    expect(isSafeCitationUrl("http://vbpl.vn/doc")).toBe(false);
    expect(isSafeCitationUrl("https://user:pass@vbpl.vn/doc")).toBe(false);
    expect(isSafeCitationUrl("https://vbpl.vn:8443/doc")).toBe(false);
    expect(isSafeCitationUrl("https://example.invalid/test")).toBe(false);
  });

  it("normalizes conversation titles within 1..80 characters", () => {
    expect(normalizeConversationTitle("   ")).toBe("Hội thoại mới");
    expect(normalizeConversationTitle("a".repeat(120)).length).toBe(80);
  });
});

describe("Strict API v1.0.0 Zod Schemas", () => {
  it("rejects malformed login/session/conversation/readiness payloads", () => {
    expect(AuthenticatedUserSchema.safeParse({ user: { username: "" } }).success).toBe(false);
    expect(AuthenticatedUserSchema.safeParse({ user: { username: "a", extra: 1 } }).success).toBe(false);
    expect(ConversationDetailSchema.safeParse({ id: "c1" }).success).toBe(false);
    expect(
      ReadinessSchema.safeParse({
        status: "ready",
        checks: { database: "ready", m9_artifacts: "ready" }, // missing public_answer
      }).success,
    ).toBe(false);
  });

  it("accepts HTTP 200 readiness with public_answer=blocked without inferring authorized", () => {
    const parsed = ReadinessSchema.safeParse({
      status: "ready",
      checks: {
        database: "ready",
        m9_artifacts: "M9_RUNTIME_PINS_REQUIRED",
        public_answer: "blocked",
      },
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.checks.public_answer).toBe("blocked");
    }
  });

  it("rejects malformed conversation list separately from malformed conversation detail and oversized collections", () => {
    expect(ConversationListSchema.safeParse({ conversations: "not-an-array" }).success).toBe(false);
    expect(ConversationListSchema.safeParse({ conversations: [{ id: "bad-uuid" }] }).success).toBe(false);
    expect(ConversationDetailSchema.safeParse({ id: "c1" }).success).toBe(false);

    // PROD-FE-015: Oversized collections must be rejected by bounded schema constraints
    const validUuid = "11111111-1111-4111-8111-111111111111";
    const oversizedList = Array.from({ length: 101 }, () => ({
      id: validUuid,
      title: "Hội thoại",
      created_at: 1700000000,
      updated_at: 1700000000,
    }));
    expect(ConversationListSchema.safeParse({ conversations: oversizedList }).success).toBe(false);

    const oversizedMessages = Array.from({ length: 201 }, () => ({
      role: "user" as const,
      message_id: validUuid,
      text: "Tin nhắn",
      created_at: 1700000000,
    }));
    expect(
      ConversationDetailSchema.safeParse({
        id: validUuid,
        title: "Hội thoại",
        created_at: 1700000000,
        updated_at: 1700000000,
        messages: oversizedMessages,
      }).success,
    ).toBe(false);
  });

  it("validates a complete LocalRetrievalResponse and rejects when only result.pipeline is removed", () => {
    const validPayload = {
      mode: "LOCAL_RETRIEVAL_TEST_ONLY",
      result: {
        status: "OK",
        profile_id: "P2",
        snapshot_id: "snap-2026-01",
        manifest_sha256: "a".repeat(64),
        temporal_filter_applied: false,
        candidates: [{ vid: "vid-1", rrf_score: 0.91 }],
        pipeline: {
          status: "OK",
          adapter_version: "1.0.0",
          candidate_budget: 20,
          temporal_filter_applied: true,
          counts: { retrieved: 1 },
          evidence_vids: ["vid-1"],
          graph_evidence_vids: [],
          citations: [
            {
              vid: "vid-1",
              source_file: "nd168.pdf",
              source_file_sha256: "b".repeat(64),
              page_start: 1,
              page_end: 2,
              exact_source_span: "Điều 7 Khoản 7",
            },
          ],
          graph_links: [
            {
              source_vid: "vid-1",
              target_vid: "vid-2",
              relation: "AMENDS",
              provenance: { source: "kg" },
            },
          ],
        },
      },
    };
    expect(LocalRetrievalResponseSchema.safeParse(validPayload).success).toBe(true);

    const { pipeline: _removed, ...resultWithoutPipeline } = validPayload.result;
    void _removed;
    const missingPipelineOnly = {
      ...validPayload,
      result: resultWithoutPipeline,
    };
    expect(LocalRetrievalResponseSchema.safeParse(missingPipelineOnly).success).toBe(false);
  });

  it("validates LegalCitation date and URL strictly", () => {
    const valid = LegalCitationSchema.safeParse({
      document_id: "doc-1",
      provision_id: "prov-1",
      version_id: "ver-1",
      document_number: "168/2024/NĐ-CP",
      article: "Điều 7",
      clause: "Khoản 7",
      point: "Điểm c",
      applicable_date: "2025-01-01",
      source_url: "https://vbpl.vn/TW/Pages/vbpq-toanvan.aspx?ItemID=168889",
      page_start: 12,
      page_end: 13,
      evidence_sha256: "a".repeat(64),
      excerpt: "Không chấp hành hiệu lệnh của đèn tín hiệu giao thông.",
    });
    expect(valid.success).toBe(true);

    const badDate = LegalCitationSchema.safeParse({
      document_id: "doc-1",
      provision_id: "prov-1",
      version_id: "ver-1",
      document_number: "168/2024/NĐ-CP",
      article: "Điều 7",
      clause: "Khoản 7",
      point: null,
      applicable_date: "2026-99-99",
      source_url: "https://vbpl.vn/doc",
      page_start: 1,
      page_end: 1,
      evidence_sha256: "a".repeat(64),
    });
    expect(badDate.success).toBe(false);
  });
});

describe("apiClient fail-closed guard (PROD-FE-007)", () => {
  it("Case A: rejects unexpected HTTP 200 ANSWER when public_answer is blocked", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ decision: "ANSWER", answer: "Fake legal advice" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );

    const res = await apiClient.sendChat(
      { conversation_id: "conv-1", message_id: "msg-1", message: "Test" },
      { publicAnswerAuthorized: false },
    );

    expect(res.ok).toBe(false);
    expect(res.errorCode).toBe("UNEXPECTED_CHAT_CONTRACT");
    expect(res.data).toBeNull();
    fetchMock.mockRestore();
  });

  it("Case B: rejects unexpected HTTP 200 ANSWER under API v1.0.0 even when public_answer is ready", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ decision: "ANSWER", answer: "Unapproved v1.0.0 legal advice" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );

    const res = await apiClient.sendChat(
      { conversation_id: "conv-1", message_id: "msg-2", message: "Test" },
      { publicAnswerAuthorized: true },
    );

    expect(res.ok).toBe(false);
    expect(res.errorCode).toBe("UNEXPECTED_CHAT_CONTRACT");
    expect(res.data).toBeNull();
    fetchMock.mockRestore();
  });
});
