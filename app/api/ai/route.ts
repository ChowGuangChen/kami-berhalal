// Shared AI endpoint (Google Gemini). Both modules call it through askAI() in lib/ai.ts.
// Key: GEMINI_API_KEY in .env.local (never commit it), or a key pasted in the app's AI settings (sent per request).
// With no key it answers 501 and askAI() falls back to offline rules.

const MODELS = [process.env.GEMINI_MODEL || "gemini-3.5-flash", "gemini-3.5-flash-lite"];

const SYSTEM = `You help Malaysian food and beverage owners decide whether JAKIM halal certification is worth it.
You receive a task and JSON with the app's own data (DOSM census figures, OpenStreetMap places, the owner's numbers).
Rules:
- Base every number on the input data. If you must assume something, say so in the assumptions list.
- Never invent statistics, sources, restaurant names or prices that are not in the input.
- Plain English a stall owner understands; short sentences; ringgit as "RM 1,234".
- Be honest: if the data says certification will not pay, say so plainly.`;

export async function POST(req: Request) {
  const apiKey = req.headers.get("x-gemini-key")?.trim() || process.env.GEMINI_API_KEY;
  if (!apiKey) return Response.json({ error: "no-key" }, { status: 501 });

  let body: { task?: string; input?: unknown; instructions?: string; schema?: unknown };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "bad-json" }, { status: 400 });
  }
  if (!body.task) return Response.json({ error: "missing-task" }, { status: 400 });

  const payload = {
    systemInstruction: { parts: [{ text: SYSTEM }] },
    contents: [{ role: "user", parts: [{ text: `Task: ${body.task}\n${body.instructions ?? ""}\n\nInput JSON:\n${JSON.stringify(body.input)}` }] }],
    generationConfig: {
      ...(body.schema ? { responseMimeType: "application/json", responseSchema: body.schema } : {}),
      // Less thinking keeps a scan under a minute; sorting places needs little reasoning.
      thinkingConfig: { thinkingLevel: /classify/.test(String(body.task)) ? "low" : "medium" },
    },
  };

  let last = "network";
  for (const model of MODELS) {
    try {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": apiKey },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => ({}));
      if (res.status === 429 || res.status === 503 || res.status === 404) { last = res.status === 429 ? "rate-limited" : `api-${res.status}`; continue; }
      if (res.status === 400 || res.status === 401 || res.status === 403) return Response.json({ error: res.status === 400 ? "bad-request" : "bad-key" }, { status: res.status });
      if (!res.ok) { last = `api-${res.status}`; continue; }
      const cand = json.candidates?.[0];
      const text: string = (cand?.content?.parts ?? []).map((p: { text?: string }) => p.text ?? "").join("").trim();
      if (!text) { last = cand?.finishReason ? `blocked-${cand.finishReason}` : "empty"; continue; }
      return Response.json({ text, model });
    } catch {
      last = "network";
    }
  }
  return Response.json({ error: last }, { status: 502 });
}
