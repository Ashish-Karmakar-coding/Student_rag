/**
 * apps/backend/src/ingestion/conceptTagger.ts
 *
 * Extracts academic concept tags from each chunk using an LLM.
 *
 * Prompt design:
 *   - Asks for 2–5 lowercase concept strings per numbered excerpt
 *   - Requests a strict JSON object keyed by excerpt number
 *   - Falls back to ["general"] on any parse failure
 *
 * Batching strategy:
 *   - Sends CHUNKS_PER_CALL chunks per LLM call, PARALLEL_CALLS calls at a time
 *   - Each call is independent; one failure only falls back that group
 *
 * Subject inference:
 *   - After tagging all chunks, the most frequent concept prefix is used
 *     as the "subject" for the file (e.g. "biology", "history")
 */

import type { LLMProvider } from "../providers/base.js";
import { ConceptTagArraySchema } from "@study-tutor/shared";
import type { Chunk } from "./chunker.js";

// One LLM call tags CHUNKS_PER_CALL chunks; PARALLEL_CALLS calls run at once.
// A 30-page PDF (~135 chunks) is ~14 calls in 3 rounds instead of 135 calls,
// which keeps upload inside Vercel's 60s limit and under provider rate limits.
const CHUNKS_PER_CALL = 10;
const PARALLEL_CALLS = 5;
const EXCERPT_CHARS = 800; // LLM doesn't need the full chunk for tagging
const FALLBACK_TAG = ["general"];

// ── Tagging system prompt ─────────────────────────────────────────────────────

const SYSTEM_PROMPT = `You are an academic concept extractor.
Your job is to identify the key academic concepts discussed in numbered text excerpts.
Rules:
- Return ONLY a valid JSON object mapping each excerpt number to an array of lowercase strings
- Include 2 to 5 concepts per excerpt
- Use specific academic terms (e.g. "mitosis" not "biology stuff")
- No markdown code fences, no explanation, just the raw JSON object
- Example output: {"1":["mitosis","cell cycle"],"2":["meiosis","crossing over"]}`;

// ── Prompt builder ────────────────────────────────────────────────────────────

function buildTagPrompt(chunks: Chunk[]): string {
  const excerpts = chunks
    .map((c, i) => `[${i + 1}]\n${c.text.slice(0, EXCERPT_CHARS)}`)
    .join("\n\n");
  return `Extract 2–5 key academic concepts from each of these ${chunks.length} excerpts.
Return ONLY a JSON object with keys "1" to "${chunks.length}". No markdown.

${excerpts}`;
}

// ── Safe JSON parse for LLM output ───────────────────────────────────────────

/**
 * Parses {"1":[...],"2":[...]} into one tag list per excerpt.
 * Any excerpt the LLM skipped or got wrong gets the fallback tag; numbered keys
 * keep tags aligned with their chunk even when some are missing.
 */
export function parseBatchTags(raw: string, count: number): string[][] {
  let obj: Record<string, unknown> = {};
  try {
    const cleaned = raw.replace(/```json\s*/gi, "").replace(/```\s*/gi, "");
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start !== -1 && end > start) {
      const parsed = JSON.parse(cleaned.slice(start, end + 1)) as unknown;
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        obj = parsed as Record<string, unknown>;
      }
    }
  } catch {
    // fall through: every excerpt gets the fallback tag
  }

  return Array.from({ length: count }, (_, i) => {
    const result = ConceptTagArraySchema.safeParse(obj[String(i + 1)]);
    if (!result.success) return FALLBACK_TAG;
    const tags = result.data.map((t) => t.trim()).filter((t) => t.length > 0);
    return tags.length > 0 ? tags : FALLBACK_TAG;
  });
}

// ── One LLM call for a group of chunks ────────────────────────────────────────

async function tagGroup(group: Chunk[], llm: LLMProvider): Promise<string[][]> {
  try {
    const raw = await llm.complete(buildTagPrompt(group), SYSTEM_PROMPT);
    return parseBatchTags(raw, group.length);
  } catch (err) {
    console.warn(
      `[conceptTagger] Failed to tag chunks ${group[0]?.index}–${group.at(-1)?.index}:`,
      err instanceof Error ? err.message : err
    );
    return group.map(() => FALLBACK_TAG);
  }
}

// ── Public API ────────────────────────────────────────────────────────────────

export interface TaggedChunk extends Chunk {
  conceptTags: string[];
}

/**
 * Tags all chunks in a document with concept labels.
 *
 * @param chunks  Chunks from chunkDocument()
 * @param llm     The LLM provider for this user
 * @returns       Chunks with conceptTags attached, in input order
 */
export async function tagChunks(
  chunks: Chunk[],
  llm: LLMProvider
): Promise<TaggedChunk[]> {
  const groups: Chunk[][] = [];
  for (let i = 0; i < chunks.length; i += CHUNKS_PER_CALL) {
    groups.push(chunks.slice(i, i + CHUNKS_PER_CALL));
  }

  const tagged: TaggedChunk[] = [];
  for (let i = 0; i < groups.length; i += PARALLEL_CALLS) {
    const round = groups.slice(i, i + PARALLEL_CALLS);
    const results = await Promise.all(round.map((g) => tagGroup(g, llm)));
    round.forEach((group, g) =>
      group.forEach((chunk, j) =>
        tagged.push({ ...chunk, conceptTags: results[g]?.[j] ?? FALLBACK_TAG })
      )
    );
  }

  return tagged;
}

/**
 * Infers a single subject label for a whole file from its tagged chunks.
 * Uses the most frequently appearing concept as a rough subject proxy.
 * Returns "general" if no clear winner.
 */
export function inferSubject(taggedChunks: TaggedChunk[]): string {
  const freq = new Map<string, number>();

  for (const chunk of taggedChunks) {
    for (const tag of chunk.conceptTags) {
      freq.set(tag, (freq.get(tag) ?? 0) + 1);
    }
  }

  if (freq.size === 0) return "general";

  const sorted = [...freq.entries()].sort((a, b) => b[1] - a[1]);
  return sorted[0]?.[0] ?? "general";
}

/**
 * Collects all unique concept tags from a set of tagged chunks.
 */
export function collectUniqueConcepts(chunks: TaggedChunk[]): string[] {
  const set = new Set<string>();
  for (const chunk of chunks) {
    for (const tag of chunk.conceptTags) {
      set.add(tag);
    }
  }
  return [...set];
}
