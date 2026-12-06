// The cost module's Gemini calls: reading uploads, the JAKIM source lookup, the gap check and fix options.
// Ported from the teammate's Express server (server/index.ts → /api/ai).

import { aiError, runAi } from "@/modules/cost/server/ai";

export const maxDuration = 300;

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "The request could not be read." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  try {
    return Response.json(await runAi(body), { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const e = aiError(error);
    if (e.status >= 429) console.error("[cost/ai]", error instanceof Error ? `${error.name}: ${error.message.slice(0, 400)}` : error);
    return Response.json({ error: e.message, code: e.code }, { status: e.status, headers: { "Cache-Control": "no-store" } });
  }
}
