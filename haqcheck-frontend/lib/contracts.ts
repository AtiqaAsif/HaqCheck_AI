import { z } from 'zod';

export const ALLOWED_MIME_TYPES = [
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'text/plain',
  'text/markdown',
] as const;

export type AllowedMimeType = (typeof ALLOWED_MIME_TYPES)[number];

export const ApiErrorSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
  }),
});
export type ApiError = z.infer<typeof ApiErrorSchema>;

export const HealthResponseSchema = z.object({
  ok: z.literal(true),
  version: z.string(),
  commit: z.string(),
  time: z.string(),
  env: z.object({
    llm: z.boolean(),
    storage: z.boolean(),
  }),
});
export type HealthResponse = z.infer<typeof HealthResponseSchema>;

export const PageInfoSchema = z.object({
  page: z.number().int().min(1),
  text: z.string(),
  source: z.enum(['text', 'vision']),
  charCount: z.number().int().min(0),
});
export type PageInfo = z.infer<typeof PageInfoSchema>;

export const UploadResponseSchema = z.object({
  docId: z.string(),
  filename: z.string(),
  mimeType: z.string(),
  pageCount: z.number().int().min(0),
  pages: z.array(PageInfoSchema),
  text: z.string(),
  chunkCount: z.number().int().min(0),
  warnings: z.array(z.string()),
  truncated: z.boolean(),
});
export type UploadResponse = z.infer<typeof UploadResponseSchema>;

export const ChunkSourceSchema = z.enum(['document', 'kb']);
export type ChunkSource = z.infer<typeof ChunkSourceSchema>;

export const ChunkSchema = z.object({
  id: z.string(),
  docId: z.string(),
  source: ChunkSourceSchema,
  title: z.string(),
  pageStart: z.number().int().min(1),
  pageEnd: z.number().int().min(1),
  text: z.string(),
  ordinal: z.number().int().min(0),
  sourceUrl: z.string().optional(),
  sourceDate: z.string().optional(),
});
export type Chunk = z.infer<typeof ChunkSchema>;

export const RetrieveRequestSchema = z.object({
  query: z.string().trim().min(1, 'query must be a non-empty string').max(1000),
  docId: z.string().trim().min(1).optional(),
  scope: z.enum(['document', 'kb', 'both']).default('both'),
  topK: z.number().int().min(1).max(20).default(5),
});
export type RetrieveRequest = z.infer<typeof RetrieveRequestSchema>;

export const RetrieveResultItemSchema = z.object({
  chunkId: z.string(),
  source: ChunkSourceSchema,
  title: z.string(),
  pageStart: z.number().int().min(1),
  pageEnd: z.number().int().min(1),
  score: z.number(),
  text: z.string(),
  citation: z.string(),
  sourceUrl: z.string().optional(),
  sourceDate: z.string().optional(),
});
export type RetrieveResultItem = z.infer<typeof RetrieveResultItemSchema>;

export const RetrieveResponseSchema = z.object({
  results: z.array(RetrieveResultItemSchema),
  noRelevantResults: z.boolean(),
  queryMs: z.number().min(0),
});
export type RetrieveResponse = z.infer<typeof RetrieveResponseSchema>;

export const DocumentGetResponseSchema = UploadResponseSchema.extend({
  createdAt: z.string(),
});
export type DocumentGetResponse = z.infer<typeof DocumentGetResponseSchema>;

export const SampleSummarySchema = z.object({
  id: z.string(),
  title: z.string(),
  filename: z.string(),
  mimeType: z.string(),
  pageCount: z.number().int().min(1),
  description: z.string(),
});
export type SampleSummary = z.infer<typeof SampleSummarySchema>;

export const SamplesListResponseSchema = z.object({
  samples: z.array(SampleSummarySchema),
});
export type SamplesListResponse = z.infer<typeof SamplesListResponseSchema>;

export const AskRequestSchema = z.object({
  question: z.string().trim().min(1, 'question must be a non-empty string').max(1000),
  docId: z.string().trim().min(1).optional(),
});
export type AskRequest = z.infer<typeof AskRequestSchema>;

export const AskCitationSchema = z.object({
  title: z.string(),
  pageStart: z.number().int().min(1),
  pageEnd: z.number().int().min(1),
  citation: z.string(),
  source: ChunkSourceSchema,
  sourceUrl: z.string().optional(),
});
export type AskCitation = z.infer<typeof AskCitationSchema>;

export const AskResponseSchema = z.object({
  answer: z.string(),
  citations: z.array(AskCitationSchema),
  noRelevantResults: z.boolean(),
});
export type AskResponse = z.infer<typeof AskResponseSchema>;
