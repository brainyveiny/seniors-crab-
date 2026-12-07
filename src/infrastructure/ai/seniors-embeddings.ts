/**
 * Text embeddings for the AI doubt solver's semantic search.
 * Providers mirror the chat providers: gemini | openai | ollama.
 * No imports, so `scripts/seniors-backfill-embeddings.mjs` can load it directly.
 *
 * Env (all optional):
 *   SENIORS_EMBEDDING_PROVIDER    gemini | openai | ollama (defaults to the chat provider choice)
 *   SENIORS_EMBEDDING_MODEL       gemini-embedding-001 | text-embedding-3-small | nomic-embed-text
 *   SENIORS_EMBEDDING_DIMENSIONS  output size for gemini/openai (default 768 for gemini)
 * Keys reuse GEMINI_API_KEY / OPENAI_API_KEY / OLLAMA_BASE_URL.
 */

export type SeniorsEmbeddingConfig = {
  provider: "gemini" | "openai" | "ollama";
  model: string;
  apiKey?: string;
  baseUrl?: string;
  dimensions?: number;
};

type Env = Record<string, string | undefined>;

function read(source: Env, name: string) {
  return source[name]?.trim() || "";
}

function ollamaBaseUrl(source: Env) {
  const explicit =
    read(source, "OLLAMA_BASE_URL") || read(source, "OLLAMA_HOST") || read(source, "SENIORS_AI_BASE_URL");
  if (!explicit) return "http://127.0.0.1:11434/v1";
  const cleaned = explicit.replace(/\/$/, "");
  if (cleaned.endsWith("/v1")) return cleaned;
  if (cleaned.endsWith("/api")) return `${cleaned.slice(0, -4)}/v1`;
  return `${cleaned}/v1`;
}

export function getSeniorsEmbeddingConfig(source: Env = process.env): SeniorsEmbeddingConfig | null {
  if (read(source, "SENIORS_ISOLATED_TEST_DB") === "1") return null;
  if (read(source, "NODE_ENV") === "production" && read(source, "SENIORS_ENABLE_LIVE_AI") !== "true") return null;
  const explicit = read(source, "SENIORS_EMBEDDING_PROVIDER").toLowerCase();
  const chatProvider = read(source, "SENIORS_AI_PROVIDER").toLowerCase();
  const provider = explicit || chatProvider;
  const openaiKey = read(source, "OPENAI_API_KEY") || read(source, "SENIORS_AI_API_KEY");
  const geminiKey = read(source, "GEMINI_API_KEY") || read(source, "GOOGLE_AI_API_KEY");
  const model = read(source, "SENIORS_EMBEDDING_MODEL");
  const dimsRaw = Number(read(source, "SENIORS_EMBEDDING_DIMENSIONS"));
  const dimensions = Number.isFinite(dimsRaw) && dimsRaw > 0 ? Math.floor(dimsRaw) : undefined;
  const ollamaHint =
    provider === "ollama" ||
    Boolean(read(source, "OLLAMA_BASE_URL") || read(source, "OLLAMA_HOST") || read(source, "OLLAMA_MODEL"));

  const gemini = (): SeniorsEmbeddingConfig => ({
    provider: "gemini",
    model: model || "gemini-embedding-001",
    apiKey: geminiKey,
    dimensions: dimensions ?? 768,
  });
  const openai = (): SeniorsEmbeddingConfig => ({
    provider: "openai",
    model: model || "text-embedding-3-small",
    apiKey: openaiKey,
    baseUrl: read(source, "SENIORS_AI_BASE_URL") || "https://api.openai.com/v1",
    dimensions,
  });
  const ollama = (): SeniorsEmbeddingConfig => ({
    provider: "ollama",
    model: model || "nomic-embed-text",
    apiKey: read(source, "OLLAMA_API_KEY") || "ollama",
    baseUrl: ollamaBaseUrl(source),
  });

  if (explicit === "gemini") return geminiKey ? gemini() : null;
  if (explicit === "openai") return openaiKey ? openai() : null;
  if (explicit === "ollama") return ollama();

  if (geminiKey && provider !== "openai" && provider !== "ollama") return gemini();
  if (provider === "openai" && openaiKey) return openai();
  if (ollamaHint) return ollama();
  if (openaiKey) return openai();
  if (geminiKey) return gemini();
  return null;
}

export type EmbeddingPurpose = "document" | "query";

const BATCH = 64;
const EMBEDDING_TIMEOUT_MS = 20_000;

async function embedGemini(config: SeniorsEmbeddingConfig, texts: string[], purpose: EmbeddingPurpose) {
  const model = config.model.replace(/^models\//, "");
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:batchEmbedContents`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        // M-9: Pass API key in header to avoid exposing it in server logs/CDN access logs
        "x-goog-api-key": config.apiKey ?? "",
      },
      body: JSON.stringify({
        requests: texts.map((text) => ({
          model: `models/${model}`,
          content: { parts: [{ text }] },
          taskType: purpose === "query" ? "RETRIEVAL_QUERY" : "RETRIEVAL_DOCUMENT",
          ...(config.dimensions ? { outputDimensionality: config.dimensions } : {}),
        })),
      }),
      signal: AbortSignal.timeout(EMBEDDING_TIMEOUT_MS),
    },
  );
  const json = (await res.json().catch(() => null)) as null | {
    embeddings?: { values?: number[] }[];
    error?: { message?: string };
  };
  if (!res.ok || !json) throw new Error(`Gemini embedding request failed (${res.status})`);
  return (json.embeddings ?? []).map((e) => e.values ?? []);
}

async function embedOpenAiCompatible(config: SeniorsEmbeddingConfig, texts: string[]) {
  const base = (config.baseUrl || "https://api.openai.com/v1").replace(/\/$/, "");
  const res = await fetch(`${base}/embeddings`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${config.apiKey || "ollama"}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: config.model,
      input: texts,
      ...(config.provider === "openai" && config.dimensions ? { dimensions: config.dimensions } : {}),
    }),
    signal: AbortSignal.timeout(EMBEDDING_TIMEOUT_MS),
  });
  const json = (await res.json().catch(() => null)) as null | {
    data?: { embedding?: number[]; index?: number }[];
    error?: { message?: string } | string;
  };
  if (!res.ok || !json) {
    throw new Error(`${config.provider} embedding request failed (${res.status})`);
  }
  return [...(json.data ?? [])]
    .sort((a, b) => (a.index ?? 0) - (b.index ?? 0))
    .map((d) => d.embedding ?? []);
}

/** Embed texts in batches. Throws on provider errors or a count mismatch. */
export async function embedSeniorsTexts(
  config: SeniorsEmbeddingConfig,
  texts: string[],
  purpose: EmbeddingPurpose,
): Promise<number[][]> {
  const out: number[][] = [];
  for (let i = 0; i < texts.length; i += BATCH) {
    let batch = texts.slice(i, i + BATCH);
    // nomic-embed-text expects task prefixes for retrieval.
    if (config.provider === "ollama" && /nomic/i.test(config.model)) {
      const prefix = purpose === "query" ? "search_query: " : "search_document: ";
      batch = batch.map((t) => prefix + t);
    }
    const vectors =
      config.provider === "gemini"
        ? await embedGemini(config, batch, purpose)
        : await embedOpenAiCompatible(config, batch);
    if (vectors.length !== batch.length || vectors.some((v) => v.length === 0)) {
      throw new Error("Embedding provider returned an unexpected response");
    }
    out.push(...vectors);
  }
  return out;
}
