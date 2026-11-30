/**
 * Backfill the AI doubt solver's semantic index (SeniorsContentEmbedding) for
 * every topic that already has published notes. Safe to re-run: unchanged
 * topics are skipped (content hash), changed ones are re-embedded.
 *
 * Prerequisites:
 *   1. Apply prisma/migrations/20261118130000_ai_doubt_solver_embeddings/migration.sql
 *   2. An embedding provider: GEMINI_API_KEY, OPENAI_API_KEY (+ SENIORS_AI_PROVIDER=openai),
 *      or Ollama (SENIORS_AI_PROVIDER=ollama, `ollama pull nomic-embed-text`).
 *
 * Usage:
 *   node scripts/seniors-backfill-embeddings.mjs                # all schools
 *   node scripts/seniors-backfill-embeddings.mjs --tenant demo  # one school (tenant slug)
 *   node scripts/seniors-backfill-embeddings.mjs --dry-run      # count chunks, no API calls/writes
 *   node scripts/seniors-backfill-embeddings.mjs --force        # re-embed even if unchanged
 */
import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import pg from "pg";
import { buildTopicRagSections, chunkTopicSections, ragHash } from "../src/shared/lib/seniors-rag.ts";
import { embedSeniorsTexts, getSeniorsEmbeddingConfig } from "../src/infrastructure/ai/seniors-embeddings.ts";

const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const force = args.includes("--force");
const tenantIdx = args.indexOf("--tenant");
const tenantSlug = tenantIdx >= 0 ? args[tenantIdx + 1] : undefined;

const config = getSeniorsEmbeddingConfig();
if (!config && !dryRun) {
  console.error(
    "No embedding provider configured. Set GEMINI_API_KEY, OPENAI_API_KEY (with SENIORS_AI_PROVIDER=openai) or SENIORS_AI_PROVIDER=ollama.",
  );
  process.exit(1);
}

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });

async function main() {
  const tenants = await prisma.tenant.findMany({
    where: tenantSlug ? { slug: tenantSlug } : {},
    select: { id: true, slug: true },
  });
  if (tenants.length === 0) {
    console.log(tenantSlug ? `No school with slug "${tenantSlug}".` : "No schools found.");
    return;
  }
  console.log(
    `Embedding provider: ${config ? `${config.provider} / ${config.model}` : "(none — dry run)"}${dryRun ? " [dry run]" : ""}`,
  );

  const totals = { topics: 0, indexed: 0, unchanged: 0, empty: 0, failed: 0, chunks: 0 };
  for (const tenant of tenants) {
    const topics = await prisma.seniorsTopic.findMany({
      where: { tenantId: tenant.id },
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
    for (const topic of topics) {
      totals.topics += 1;
      const chunks = chunkTopicSections(topic.title, buildTopicRagSections(topic));
      if (chunks.length === 0) {
        totals.empty += 1;
        continue;
      }
      totals.chunks += chunks.length;
      if (dryRun) continue;
      const hash = ragHash(`${config.provider}|${config.model}|${chunks.map((c) => c.text).join("\u0000")}`);
      try {
        if (!force) {
          const existing = await prisma.seniorsContentEmbedding.findFirst({
            where: { tenantId: tenant.id, topicId: topic.id, chunkIndex: 0 },
            select: { contentHash: true },
          });
          if (existing?.contentHash === hash) {
            totals.unchanged += 1;
            continue;
          }
        }
        const vectors = await embedSeniorsTexts(config, chunks.map((c) => c.text), "document");
        await prisma.$transaction([
          prisma.seniorsContentEmbedding.deleteMany({ where: { tenantId: tenant.id, topicId: topic.id } }),
          prisma.seniorsContentEmbedding.createMany({
            data: chunks.map((chunk, i) => ({
              tenantId: tenant.id,
              topicId: topic.id,
              chunkIndex: chunk.index,
              sourceLabel: chunk.label,
              text: chunk.text,
              provider: config.provider,
              model: config.model,
              dims: vectors[i].length,
              embedding: vectors[i],
              contentHash: hash,
            })),
          }),
        ]);
        totals.indexed += 1;
        console.log(`  [${tenant.slug}] ${topic.title}: ${chunks.length} chunks`);
      } catch (error) {
        totals.failed += 1;
        const message = error instanceof Error ? error.message : String(error);
        if (error?.code === "P2021") {
          console.error("SeniorsContentEmbedding table is missing — apply the migration first.");
          process.exitCode = 1;
          return;
        }
        console.error(`  [${tenant.slug}] ${topic.title}: FAILED — ${message}`);
      }
    }
  }
  console.log(
    `Done. topics=${totals.topics} indexed=${totals.indexed} unchanged=${totals.unchanged} no-notes=${totals.empty} failed=${totals.failed} chunks=${totals.chunks}`,
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
    await pool.end();
  });
