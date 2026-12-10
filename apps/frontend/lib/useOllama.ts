/**
 * apps/frontend/lib/useOllama.ts
 *
 * Browser-side Ollama client. Used by the chat, quiz and settings pages when
 * provider === "ollama".
 *
 * The browser talks to Ollama on the user's own machine directly:
 *   browser → http://localhost:11434/api/generate
 * The deployed site's servers never touch Ollama; they only do retrieval
 * (Pinecone) and mastery bookkeeping. For this to work Ollama must be started
 * with OLLAMA_ORIGINS allowing this site's origin (see the Settings page).
 */

"use client";

/** fetch() against Ollama with errors a student can act on. */
async function ollamaFetch(ollamaUrl: string, path: string, init?: RequestInit): Promise<Response> {
  const base = ollamaUrl.replace(/\/$/, "");
  let response: Response;
  try {
    response = await fetch(`${base}${path}`, init);
  } catch {
    // Network or CORS failure — the browser hides which one
    throw new Error(
      `Can't reach Ollama at ${base}. Make sure "ollama serve" is running with ` +
      `OLLAMA_ORIGINS allowing ${typeof window !== "undefined" ? window.location.origin : "this site"} ` +
      `(see Settings), and allow local network access if your browser asks.`
    );
  }
  if (!response.ok) {
    const err = (await response.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error ? `Ollama: ${err.error}` : `Ollama returned ${response.status}`);
  }
  return response;
}

export interface OllamaChunk {
  response?: string;   // /api/generate streaming format
  message?: { content: string }; // /api/chat streaming format
  done: boolean;
}

/**
 * Calls local Ollama and returns the full response text.
 * Non-streaming — used by quiz question generation and answer evaluation.
 */
export async function ollamaComplete(
  prompt: string,
  system: string,
  model: string,
  ollamaUrl: string = "http://localhost:11434"
): Promise<string> {
  const response = await ollamaFetch(ollamaUrl, "/api/generate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ model, prompt, system, stream: false }),
  });

  const data = await response.json();
  return (data.response as string) ?? "";
}

/**
 * Calls local Ollama and streams response tokens.
 * Used by the chat page for real-time streaming output — mirrors useStream.ts
 * but routes directly from the browser to localhost.
 */
export async function* ollamaStream(
  prompt: string,
  system: string,
  model: string,
  ollamaUrl: string = "http://localhost:11434"
): AsyncGenerator<string> {
  const response = await ollamaFetch(ollamaUrl, "/api/generate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ model, prompt, system, stream: true }),
  });

  const reader = response.body?.getReader();
  if (!reader) throw new Error("Ollama: no response body");

  const decoder = new TextDecoder();
  let buffer = ""; // a JSON line can be split across network chunks

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? ""; // keep the unfinished last line for the next read
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      const parsed = JSON.parse(trimmed) as OllamaChunk;
      if (parsed.response) yield parsed.response;
      if (parsed.done) return;
    }
  }
}

/** Names of the models installed in the user's Ollama (e.g. "llama3.2:latest"). */
export async function listOllamaModels(ollamaUrl: string = "http://localhost:11434"): Promise<string[]> {
  const res = await ollamaFetch(ollamaUrl, "/api/tags");
  const data = (await res.json()) as { models?: Array<{ name: string }> };
  return (data.models ?? []).map((m) => m.name);
}
