// Shared AI helper. Both modules call askAI() so the provider can be swapped in one place.
//
// TODO(team): wire a real model. Options:
//   - Add a Route Handler (app/api/ai/route.ts) that calls your LLM provider with a key from .env.local,
//     then fetch("/api/ai") from here. Never put API keys in client code.
//   - Keep this mock for the offline demo, since the organisers give no API tokens.

export interface AIRequest {
  task: string; // e.g. "compliance-gaps", "uplift-explanation"
  input: unknown;
}

export interface AIResponse {
  text: string;
  data?: unknown;
  isMock: boolean;
}

export async function askAI(req: AIRequest): Promise<AIResponse> {
  await new Promise((r) => setTimeout(r, 400)); // feels like a call in the demo
  return {
    text: `[mock AI answer for "${req.task}"] Replace lib/ai.ts with a real model call.`,
    isMock: true,
  };
}
