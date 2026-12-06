// Fraud checks for real survey answers, run on the server before an answer can be paid. OWNER: chow.
// 1. Rules: location, speed, attention check, duplicate phone / device / network, contradictions.
// 2. Gemini reads the whole answer and judges whether it is genuine.
// Hard rule failures block payment whatever Gemini says. The owner always makes the final call.

import { CHECK_ANSWER, INTENT_OPTIONS, type Flag, type Survey, type SurveyResponse, type Verdict } from "./types";

type Draft = Omit<SurveyResponse, "flags" | "gemini" | "trust" | "verdict" | "status">;

export function ruleFlags(r: Draft, s: Survey, earlier: SurveyResponse[]): Flag[] {
  const f: Flag[] = [];
  const a = r.answers;
  if (!r.geo) f.push({ code: "no-location", text: "Didn't share phone location", hard: true });
  else if (r.distanceM != null && r.distanceM > s.radiusM) f.push({ code: "outside", text: `Answered ${(r.distanceM / 1000).toFixed(1)} km from the shop (limit ${s.radiusM / 1000} km)`, hard: true });
  else if (r.geo.accuracyM > 1500) f.push({ code: "vague-location", text: `Location only accurate to ${Math.round(r.geo.accuracyM)} m` });
  if (earlier.some((e) => e.phone === r.phone)) f.push({ code: "dup-phone", text: "This phone number already answered", hard: true });
  if (earlier.some((e) => e.deviceId === r.deviceId)) f.push({ code: "dup-device", text: "Same phone already sent an answer", hard: true });
  const sameNet = earlier.filter((e) => e.ipHash === r.ipHash).length;
  if (sameNet >= 2) f.push({ code: "same-network", text: `${sameNet} earlier answers came from the same network` });
  if (r.seconds < s.minSeconds) f.push({ code: "too-fast", text: `Finished in ${r.seconds} s (expected at least ${s.minSeconds} s)` });
  if (a.check !== CHECK_ANSWER) f.push({ code: "attention", text: "Failed the attention check question", hard: true });
  if (a.nearby === "no") f.push({ code: "not-local", text: "Says they don't live, work or study nearby" });
  if (a.religion === "muslim" && a.often === "weekly") f.push({ code: "contradiction", text: "Muslim respondent says they eat at a non-halal shop every week" });
  if (a.religion === "muslim" && (a.spendRM ?? 0) > 200) f.push({ code: "odd-spend", text: `Says they spend RM ${a.spendRM} on a meal` });
  if (a.religion === "muslim" && a.halalRule === "certified" && (a.often === "weekly" || a.often === "monthly"))
    f.push({ code: "contradiction-rule", text: "Says they only eat at certified places, but eats at this non-halal shop regularly" });
  if (a.religion === "not-muslim" && a.often === "never" && a.tasteChange === "stop") f.push({ code: "contradiction-stop", text: "Never eats there, but says they would stop coming" });
  return f;
}

const SCHEMA = {
  type: "OBJECT",
  properties: { verdict: { type: "STRING", enum: ["pay", "check", "reject"] }, reason: { type: "STRING" } },
  required: ["verdict", "reason"],
};

export async function geminiCheck(r: Draft, s: Survey, flags: Flag[]): Promise<SurveyResponse["gemini"]> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return null;
  const a = r.answers;
  const input = {
    survey: { shop: s.shopName, area: s.areaLabel, shopIsHalalNow: false, reward: `RM ${s.rewardRM}` },
    answer: {
      religion: a.religion, livesWorksStudiesNearby: a.nearby, eatsThereNow: a.often, staysIfNoPork: a.stayIfNoPork ?? null,
      halalIntent: a.intent != null ? INTENT_OPTIONS[a.intent] : null, usualSpendRM: a.spendRM ?? null, comment: a.comment,
      age: a.age ?? null, mealsEatenOutNearby: a.meals ?? null, howTheyGetFood: a.how ?? null, eatsWith: a.party ?? null,
      halalRuleToday: a.halalRule ?? null, getsThisFoodNow: a.eatNow ?? null, wouldVisit: a.visits ?? null, whatWouldDrawThem: a.draws ?? null,
      usuallyOrders: a.order ?? null, ifTasteChanged: a.tasteChange ?? null, eatsWithMuslimsWhoCantComeNow: a.mixedGroup ?? null,
      secondsTaken: r.seconds, distanceFromShopM: r.distanceM, locationAccuracyM: r.geo?.accuracyM ?? null,
    },
    ruleFlags: flags.map((x) => x.text),
  };
  const prompt = `You check paid survey answers for fraud before a small Malaysian restaurant pays RM ${s.rewardRM}. The shop is NOT halal yet (it serves pork). Decide:
- "pay": answers hang together and look like a real local person.
- "check": something is odd but could be genuine (a human should look).
- "reject": clearly fake, careless, contradictory, nonsense or copy-pasted / AI-written comment, or someone farming rewards.
Look for: contradictions between answers (e.g. a Muslim eating weekly at a pork-serving shop, someone who never eats there saying they would stop coming), a comment that is gibberish, generic filler, off-topic or reads like AI text, a spend that is unrealistic for a casual meal in Kuala Lumpur, and the rule flags. A Muslim saying they would come IF the shop becomes halal, or wanting a halal version of its dishes, is normal and expected, not a contradiction. An empty comment alone is fine. Give the reason in under 20 plain words.

${JSON.stringify(input)}`;
  for (const model of [process.env.GEMINI_MODEL || "gemini-3.5-flash", "gemini-3.5-flash-lite"]) {
    try {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: "application/json", responseSchema: SCHEMA, thinkingConfig: { thinkingLevel: "low" } },
        }),
      });
      if (!res.ok) continue;
      const j = await res.json();
      const text = j.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? "").join("") ?? "";
      const out = JSON.parse(text) as { verdict: Verdict; reason: string };
      if (["pay", "check", "reject"].includes(out.verdict)) return { ...out, model };
    } catch { /* try next model */ }
  }
  return null;
}

/** Combine rules and Gemini into a trust score and a recommendation. */
export function decide(flags: Flag[], g: SurveyResponse["gemini"], verified: boolean): { trust: number; verdict: Verdict } {
  let trust = 100 - flags.reduce((t, f) => t + (f.hard ? 45 : 15), 0);
  if (g?.verdict === "check") trust -= 20;
  if (g?.verdict === "reject") trust -= 50;
  if (!g) trust -= 10; // no second opinion
  if (verified) trust += 5;
  trust = Math.max(0, Math.min(100, trust));
  const verdict: Verdict = flags.some((f) => f.hard) || g?.verdict === "reject" ? "reject" : flags.length || g?.verdict !== "pay" ? "check" : "pay";
  return { trust, verdict };
}
