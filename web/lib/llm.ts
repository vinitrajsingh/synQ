import "server-only";

/**
 * Minimal client for any OpenAI-compatible chat API (Groq, Gemini's OpenAI endpoint, OpenRouter, a local Ollama).
 * Configure with LLM_BASE_URL, LLM_MODEL and LLM_API_KEY. When they are missing, callers use their
 * deterministic fallback instead, so the app keeps working without any key.
 */
export function llmConfigured() {
  return Boolean(process.env.LLM_BASE_URL && process.env.LLM_MODEL && process.env.LLM_API_KEY);
}

export function llmName() {
  return process.env.LLM_MODEL ?? "";
}

function parseJson(text: string): Record<string, unknown> {
  try {
    return JSON.parse(text);
  } catch {
    const m = text.match(/\{[\s\S]*\}/); // some models wrap JSON in prose or code fences
    if (!m) throw new Error("model did not return JSON");
    return JSON.parse(m[0]);
  }
}

/** Primary model first, then LLM_FALLBACK_MODELS (comma list). On Groq each model has its own per-minute quota. */
function models(): string[] {
  const extra = (process.env.LLM_FALLBACK_MODELS ?? "").split(",").map((m) => m.trim()).filter(Boolean);
  return [...new Set([process.env.LLM_MODEL ?? "", ...extra].filter(Boolean))];
}

export async function chatJson(system: string, user: string, opts: { temperature?: number; timeoutMs?: number } = {}) {
  let last: unknown = null;
  for (const model of models()) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        return await chatJsonOnce(model, system, user, opts);
      } catch (e) {
        last = e;
        // Bad output (e.g. invalid JSON), server errors or timeouts: try the next model instead of giving up.
        if (!(e instanceof RateLimited)) break;
        // Short wait: retry this model once. Long wait: move on to the next model's quota.
        if (attempt === 0 && e.retryAfterMs <= 8000) {
          await new Promise((r) => setTimeout(r, e.retryAfterMs + 250));
          continue;
        }
        break;
      }
    }
  }
  throw last ?? new Error("No LLM model configured");
}

class RateLimited extends Error {
  constructor(public retryAfterMs: number) {
    super("LLM HTTP 429");
  }
}

/** "697ms", "30.48s", "1m26.4s" -> milliseconds */
function parseDuration(v: string | null): number | null {
  if (!v) return null;
  const m = v.match(/^(?:(\d+)m)?(?:([\d.]+)s)?(?:([\d.]+)ms)?$/);
  if (!m) return Number.isFinite(Number(v)) ? Number(v) * 1000 : null;
  return (Number(m[1] ?? 0) * 60 + Number(m[2] ?? 0)) * 1000 + Number(m[3] ?? 0);
}

async function chatJsonOnce(model: string, system: string, user: string, opts: { temperature?: number; timeoutMs?: number }) {
  const base = (process.env.LLM_BASE_URL ?? "").replace(/\/+$/, "");
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), opts.timeoutMs ?? 30_000);
  try {
    const res = await fetch(`${base}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.LLM_API_KEY}` },
      body: JSON.stringify({
        model,
        temperature: opts.temperature ?? 0.4,
        max_tokens: 900,
        response_format: { type: "json_object" },
        // reasoning models spend tokens "thinking"; a short email needs very little of it
        ...(/gpt-oss/.test(model) ? { reasoning_effort: "low" } : {}),
        messages: [{ role: "system", content: system }, { role: "user", content: user }],
      }),
      signal: ctrl.signal,
    });
    if (res.status === 429) {
      const wait = parseDuration(res.headers.get("x-ratelimit-reset-tokens")) ?? parseDuration(res.headers.get("retry-after"));
      throw new RateLimited(wait ?? 3000);
    }
    if (!res.ok) throw new Error(`LLM HTTP ${res.status}`);
    const data = await res.json();
    const content: string = data?.choices?.[0]?.message?.content ?? "";
    return parseJson(content);
  } finally {
    clearTimeout(timer);
  }
}
