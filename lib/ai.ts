// Shared AI helper. Both modules call askAI(); it posts to app/api/ai/route.ts (Google Gemini).
// Works with GEMINI_API_KEY in .env.local, or a key the user pastes in the app (kept in this browser only).
// With no key, or if the call fails, it returns `mock` (or a generic note) with isMock: true, so the demo still runs offline.

export interface AIRequest {
  task: string; // e.g. "compliance-gaps", "uplift-explanation"
  input: unknown;
  instructions?: string; // what to write, and the format (e.g. "Reply with JSON {...}")
  mock?: string; // offline answer to show when no AI is available
  schema?: unknown; // Gemini responseSchema: forces a JSON reply in this shape
}

export interface AIResponse {
  text: string;
  data?: unknown; // parsed JSON when the reply is JSON
  isMock: boolean;
  error?: string; // why the mock was used: no-key, bad-key, rate-limited, network...
  model?: string; // which Gemini model answered
}

export const AI_KEY_STORAGE = "halal-platform:gemini-key";

export function getUserAIKey(): string {
  try {
    return localStorage.getItem(AI_KEY_STORAGE) ?? "";
  } catch {
    return "";
  }
}

export function setUserAIKey(key: string) {
  try {
    if (key) localStorage.setItem(AI_KEY_STORAGE, key);
    else localStorage.removeItem(AI_KEY_STORAGE);
  } catch {
    /* ignore */
  }
}

export async function askAI(req: AIRequest): Promise<AIResponse> {
  const fallback = (error: string): AIResponse => ({
    text: req.mock ?? `[offline] Add a Gemini API key to get an AI answer for "${req.task}".`,
    data: tryJSON(req.mock),
    isMock: true,
    error,
  });
  try {
    const key = getUserAIKey();
    const res = await fetch("/api/ai", {
      method: "POST",
      headers: { "content-type": "application/json", ...(key ? { "x-gemini-key": key } : {}) },
      body: JSON.stringify({ task: req.task, input: req.input, instructions: req.instructions, schema: req.schema }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) return fallback(json.error ?? `http-${res.status}`);
    return { text: json.text, data: tryJSON(json.text), isMock: false, model: json.model };
  } catch {
    return fallback("network");
  }
}

function tryJSON(s: string | undefined): unknown {
  if (!s) return undefined;
  const m = s.match(/\{[\s\S]*\}|\[[\s\S]*\]/);
  if (!m) return undefined;
  try {
    return JSON.parse(m[0]);
  } catch {
    return undefined;
  }
}
