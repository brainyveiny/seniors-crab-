/**
 * Semantic index for the AI doubt solver (RAG over published topic notes).
 *
 * Embeddings live in "SeniorsContentEmbedding" (double precision[]), ranked with
 * cosine similarity in app code. Everything here degrades gracefully: if the
 * migration has not been applied, no embedding provider is configured, or the
 * provider errors, callers get `{ status: "unavailable" }` and keep using
 * keyword search.
 */
import { getPrismaClient } from "@/infrastructure/database/prisma";
import {
  embedSeniorsTexts,
  getSeniorsEmbeddingConfig,
  type SeniorsEmbeddingConfig,
} from "@/infrastructure/ai/seniors-embeddings";
import {
  buildTopicRagSections,
  chunkTopicSections,
  defaultMinSimilarity,
  ragHash,
  rankTopicsByChunks,
  selectRelevantTopics,
  type RagTopicHit,
} from "@/shared/lib/seniors-rag";

type EmbeddingDelegate = {
  findMany: (args: unknown) => Promise<unknown[]>;
  findFirst: (args: unknown) => Promise<unknown>;
  deleteMany: (args: unknown) => Promise<unknown>;
  createMany: (args: unknown) => Promise<unknown>;
};

function embeddingTable(): EmbeddingDelegate | null {
  const prisma = getPrismaClient() as unknown as { seniorsContentEmbedding?: EmbeddingDelegate };
  return prisma.seniorsContentEmbedding && typeof prisma.seniorsContentEmbedding.findMany === "function"
    ? prisma.seniorsContentEmbedding
    : null;
}

/** Prisma P2021 = table missing (migration not applied). */
export function isMissingEmbeddingTable(error: unknown) {
  const code = (error as { code?: string } | null)?.code;
  const message = error instanceof Error ? error.message : "";
  return code === "P2021" || /SeniorsContentEmbedding.*does not exist/i.test(message);
}

export type TopicIndexResult =
  | { status: "indexed"; chunks: number }
  | { status: "unchanged"; chunks: number }
  | { status: "empty" }
  | { status: "unconfigured" }
  | { status: "unavailable"; reason: string };

/** (Re)build the embeddings for one topic's published notes. */
export async function indexTopicEmbeddings(
  tenantId: string,
  topicId: string,
  config: SeniorsEmbeddingConfig | null = getSeniorsEmbeddingConfig(),
): Promise<TopicIndexResult> {
  const table = embeddingTable();
  if (!table) return { status: "unavailable", reason: "Prisma client has no SeniorsContentEmbedding model" };
  const prisma = getPrismaClient();
  const topic = await prisma.seniorsTopic.findFirst({
    where: { id: topicId, tenantId },
    select: {
      id: true,
      title: true,
      learningObjective: true,
      teacherExplanation: true,
      keywords: true,
      markingScheme: true,
      answerFormat: true,
      revisionChecklist: true,
      contents: {
        where: { status: "published" },
        orderBy: { sortOrder: "asc" },
        select: { contentType: true, title: true, body: true },
      },
    },
  });
  if (!topic) return { status: "empty" };

  try {
    const chunks = chunkTopicSections(topic.title, buildTopicRagSections(topic));
    if (chunks.length === 0) {
      await table.deleteMany({ where: { tenantId, topicId } });
      return { status: "empty" };
    }
    if (!config) return { status: "unconfigured" };

    const hash = ragHash(`${config.provider}|${config.model}|${chunks.map((c) => c.text).join("\u0000")}`);
    const existing = (await table.findFirst({
      where: { tenantId, topicId, chunkIndex: 0 },
      select: { contentHash: true },
    })) as { contentHash: string } | null;
    if (existing?.contentHash === hash) return { status: "unchanged", chunks: chunks.length };

    const vectors = await embedSeniorsTexts(config, chunks.map((c) => c.text), "document");
    await prisma.$transaction(async (tx) => {
      const t = (tx as unknown as { seniorsContentEmbedding: EmbeddingDelegate }).seniorsContentEmbedding;
      await t.deleteMany({ where: { tenantId, topicId } });
      await t.createMany({
        data: chunks.map((chunk, i) => ({
          tenantId,
          topicId,
          chunkIndex: chunk.index,
          sourceLabel: chunk.label,
          text: chunk.text,
          provider: config.provider,
          model: config.model,
          dims: vectors[i].length,
          embedding: vectors[i],
          contentHash: hash,
        })),
      });
    });
    return { status: "indexed", chunks: chunks.length };
  } catch (error) {
    if (isMissingEmbeddingTable(error)) {
      return { status: "unavailable", reason: "SeniorsContentEmbedding table not migrated" };
    }
    return { status: "unavailable", reason: error instanceof Error ? error.message : "Indexing failed" };
  }
}

/** Fire-and-forget wrapper used by publish/edit routes. Never throws. */
export async function reindexTopicQuietly(tenantId: string, topicId: string) {
  try {
    const result = await indexTopicEmbeddings(tenantId, topicId);
    if (result.status === "unavailable") {
      console.warn("[seniors/rag] topic not indexed:", topicId, result.reason);
    }
  } catch (error) {
    console.warn("[seniors/rag] topic indexing failed:", topicId, error);
  }
}

export type SemanticSearchResult =
  | { status: "ok"; provider: string; model: string; hits: RagTopicHit[] }
  | { status: "unavailable"; reason: string };

/** Rank the given topics against the question by embedding similarity. */
export async function semanticTopicSearch(input: {
  tenantId: string;
  topicIds: string[];
  question: string;
  limit?: number;
}): Promise<SemanticSearchResult> {
  const config = getSeniorsEmbeddingConfig();
  if (!config) return { status: "unavailable", reason: "No embedding provider configured" };
  const table = embeddingTable();
  if (!table) return { status: "unavailable", reason: "Prisma client has no SeniorsContentEmbedding model" };
  if (input.topicIds.length === 0) return { status: "ok", provider: config.provider, model: config.model, hits: [] };

  try {
    const rows = (await table.findMany({
      where: {
        tenantId: input.tenantId,
        topicId: { in: input.topicIds },
        provider: config.provider,
        model: config.model,
      },
      select: { topicId: true, sourceLabel: true, text: true, embedding: true },
      take: 20000,
    })) as { topicId: string; sourceLabel: string; text: string; embedding: number[] }[];
    if (rows.length === 0) return { status: "unavailable", reason: "No topics indexed yet" };

    const [queryVector] = await embedSeniorsTexts(config, [input.question], "query");
    const ranked = rankTopicsByChunks(queryVector, rows);
    const envFloor = Number(process.env.SENIORS_RAG_MIN_SIMILARITY);
    const hits = selectRelevantTopics(ranked, {
      minSimilarity: Number.isFinite(envFloor) && envFloor > 0 ? envFloor : defaultMinSimilarity(config.provider),
      limit: input.limit ?? 3,
    });
    return { status: "ok", provider: config.provider, model: config.model, hits };
  } catch (error) {
    if (isMissingEmbeddingTable(error)) {
      return { status: "unavailable", reason: "SeniorsContentEmbedding table not migrated" };
    }
    console.warn("[seniors/rag] semantic search failed, using keyword search:", error);
    return { status: "unavailable", reason: error instanceof Error ? error.message : "Search failed" };
  }
}
