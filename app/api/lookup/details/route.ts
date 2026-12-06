// Gemini fills in what Google Places doesn't have: likely menu items, business type, seats.
// Tries Google Search grounding first (needs a paid Gemini key); falls back to Gemini's own knowledge.
// POST { candidate } → { menuItems, type, seats, pork, note, grounded, model }
import type { Candidate } from "../route";

const SCHEMA = {
  type: "OBJECT",
  properties: {
    menuItems: { type: "ARRAY", items: { type: "STRING" } },
    type: { type: "STRING", enum: ["restaurant", "cafe", "food-stall", "bakery", "catering", "other"] },
    seats: { type: "INTEGER", nullable: true },
    servesPork: { type: "BOOLEAN", nullable: true },
    confidence: { type: "STRING", enum: ["high", "medium", "low"] },
    note: { type: "STRING" },
  },
  required: ["menuItems", "type", "confidence", "note"],
};

export async function POST(req: Request) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return Response.json({ error: "no-key" }, { status: 501 });
  const { candidate: c } = (await req.json()) as { candidate: Candidate };
  const prompt = `Malaysian food business: "${c.name}", ${c.address}. Google type: ${c.type}. Price level: ${c.priceLevel ?? "unknown"} of 4. Serves beer or wine: ${c.servesAlcohol ?? "unknown"}. ${c.summary ? "Google summary: " + c.summary : ""}
Return its likely menu: 5 to 10 of its best-known or most typical dishes and drinks, using the names Malaysians use (e.g. "Char kuey teow", "Wantan mee"). Only include dishes you have reason to believe it sells; if you only know the cuisine, give the most typical dishes for that kind of shop and say so in note. Also: business type, number of seats if known (else null), whether it serves pork (null if unknown). note: one short sentence on how sure you are and why.`;
  const call = async (model: string, grounded: boolean) => {
    const body: Record<string, unknown> = {
      contents: [{ role: "user", parts: [{ text: prompt + (grounded ? "\nSearch the web first. Reply with JSON only, matching: {menuItems: string[], type, seats, servesPork, confidence, note}." : "") }] }],
      generationConfig: grounded ? { thinkingConfig: { thinkingLevel: "low" } } : { responseMimeType: "application/json", responseSchema: SCHEMA, thinkingConfig: { thinkingLevel: "low" } },
    };
    if (grounded) body.tools = [{ google_search: {} }];
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error(String(res.status));
    const j = await res.json();
    const text: string = j.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? "").join("") ?? "";
    const json = text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1);
    return { ...JSON.parse(json), grounded, model };
  };
  const model = process.env.GEMINI_MODEL || "gemini-3.5-flash";
  for (const [m, g] of [[model, true], [model, false], ["gemini-3.5-flash-lite", false]] as [string, boolean][]) {
    try {
      return Response.json(await call(m, g));
    } catch { /* next */ }
  }
  return Response.json({ error: "Gemini unavailable" }, { status: 502 });
}
