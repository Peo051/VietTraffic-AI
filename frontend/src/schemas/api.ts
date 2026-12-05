import { z } from "zod";
import { isSafeCitationUrl, isSha256Hex, isValidCalendarDate } from "../utils/validators";

export const CanonicalUuidSchema = z
  .string()
  .regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);

export const LiveStatusSchema = z
  .object({
    status: z.literal("live"),
  })
  .strict();

export const ReadinessChecksSchema = z
  .object({
    database: z.enum(["ready", "unavailable"]),
    m9_artifacts: z.string().min(1),
    public_answer: z.enum(["ready", "blocked"]),
  })
  .strict();

export const ReadinessSchema = z
  .object({
    status: z.enum(["ready", "not_ready"]),
    checks: ReadinessChecksSchema,
  })
  .strict();

export const ApiErrorSchema = z
  .object({
    code: z.string().min(1),
    message: z.string().min(1),
  })
  .strict();

export const ErrorResponseSchema = z
  .object({
    error: ApiErrorSchema,
  })
  .strict();

export const AuthenticatedUserSchema = z
  .object({
    authenticated: z.literal(true),
    user: z
      .object({
        username: z.string().min(1).max(64),
      })
      .strict(),
  })
  .strict();

export const ConversationSummarySchema = z
  .object({
    id: CanonicalUuidSchema,
    title: z.string().min(1),
    created_at: z.number().int(),
    updated_at: z.number().int(),
  })
  .strict();

export const ConversationListSchema = z
  .object({
    conversations: z.array(ConversationSummarySchema).max(100),
  })
  .strict();

export const UserMessageSchema = z
  .object({
    role: z.literal("user"),
    message_id: CanonicalUuidSchema,
    text: z.string().min(1).max(4000),
    created_at: z.number().int(),
  })
  .strict();

export const ConversationDetailSchema = z
  .object({
    id: CanonicalUuidSchema,
    title: z.string().min(1),
    created_at: z.number().int(),
    updated_at: z.number().int(),
    messages: z.array(UserMessageSchema).max(200),
  })
  .strict();

/**
 * Citation schema for future authorized legal-answer contracts and isolated component tests.
 * Validates structure, real calendar dates, page bounds, and HTTPS URL safety.
 */
export const LegalCitationSchema = z
  .object({
    document_id: z
      .string()
      .min(1)
      .refine((v) => !v.startsWith("TOY_"), "Synthetic TOY_ document IDs are rejected"),
    provision_id: z.string().min(1),
    version_id: z.string().min(1),
    document_number: z.string().min(1),
    article: z.string().min(1),
    clause: z.string().min(1),
    point: z.string().min(1).nullable(),
    applicable_date: z
      .string()
      .refine(isValidCalendarDate, "Invalid calendar date for applicable_date"),
    source_url: z.string().refine(isSafeCitationUrl, "Unsafe or invalid citation URL"),
    page_start: z.number().int().min(1),
    page_end: z.number().int().min(1),
    evidence_sha256: z.string().refine(isSha256Hex, "Invalid SHA-256 format"),
    excerpt: z.string().trim().min(1).optional(),
  })
  .strict()
  .refine((c) => c.page_end >= c.page_start, "page_end must be >= page_start");

/**
 * OpenAPI v1.0.0 LocalRetrievalResponse schema (diagnostic-only, requires result.pipeline).
 * Retained for contract validation; diagnostic UI is omitted from normal production app.
 */
export const RuntimeCitationSchema = z
  .object({
    vid: z.string().min(1),
    source_file: z.string().min(1),
    source_file_sha256: z.string().refine(isSha256Hex, "Invalid SHA-256 format"),
    page_start: z.number().int().min(1),
    page_end: z.number().int().min(1),
    exact_source_span: z.string().min(1),
  })
  .strict()
  .refine((c) => c.page_end >= c.page_start, "page_end must be >= page_start");

export const GraphLinkSchema = z
  .object({
    source_vid: z.string().min(1),
    target_vid: z.string().min(1),
    relation: z.string().min(1),
    provenance: z.record(z.string(), z.unknown()),
  })
  .strict();

export const InferencePipelineSchema = z
  .object({
    status: z.string().min(1),
    adapter_version: z.string().min(1),
    candidate_budget: z.number().int(),
    temporal_filter_applied: z.literal(true),
    counts: z.record(z.string(), z.number().int()),
    evidence_vids: z.array(z.string()).max(200),
    graph_evidence_vids: z.array(z.string()).max(200),
    citations: z.array(RuntimeCitationSchema).max(200),
    graph_links: z.array(GraphLinkSchema).max(200),
  })
  .strict();

export const LocalRetrievalResponseSchema = z
  .object({
    mode: z.literal("LOCAL_RETRIEVAL_TEST_ONLY"),
    result: z
      .object({
        status: z.literal("OK"),
        profile_id: z.enum(["P2", "P4"]),
        snapshot_id: z.string().min(1),
        manifest_sha256: z.string().refine(isSha256Hex, "Invalid SHA-256 format"),
        temporal_filter_applied: z.literal(false),
        candidates: z
          .array(
            z
              .object({
                vid: z.string().min(1),
                rrf_score: z.number().finite().nonnegative(),
              })
              .strict(),
          )
          .max(200),
        pipeline: InferencePipelineSchema,
      })
      .strict(),
  })
  .strict();

export type LiveStatus = z.infer<typeof LiveStatusSchema>;
export type Readiness = z.infer<typeof ReadinessSchema>;
export type ApiError = z.infer<typeof ApiErrorSchema>;
export type AuthenticatedUser = z.infer<typeof AuthenticatedUserSchema>;
export type ConversationSummary = z.infer<typeof ConversationSummarySchema>;
export type ConversationDetail = z.infer<typeof ConversationDetailSchema>;
export type UserMessageRecord = z.infer<typeof UserMessageSchema>;
export type LegalCitation = z.infer<typeof LegalCitationSchema>;
export type LocalRetrievalResponse = z.infer<typeof LocalRetrievalResponseSchema>;
