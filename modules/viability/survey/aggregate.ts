// Turn real, accepted survey answers into the SurveyResult the estimate uses. OWNER: chow.
import type { SurveyInsights, SurveyResult } from "@/lib/types";
import { summarise } from "../logic";
import { PARTY_OPTIONS, VISIT_OPTIONS, type Answers, type OwnerResponse } from "./types";

/** Answers that count: the owner approved or paid them, or (not yet reviewed) the system says pay. */
export const counts = (r: OwnerResponse) => r.status === "approved" || r.status === "paid" || (r.status === "pending" && r.verdict === "pay");

export function realSurveyResult(responses: OwnerResponse[], rewardRM: number): SurveyResult | null {
  const ok = responses.filter(counts);
  const muslims = ok.filter((r) => r.answers.religion === "muslim" && r.answers.intent != null);
  const others = ok.filter((r) => r.answers.religion === "not-muslim");
  if (!muslims.length) return null;
  const intent = [0, 0, 0, 0, 0];
  let spend = 0, spendN = 0;
  for (const r of muslims) {
    intent[Math.min(4, Math.max(0, r.answers.intent!))]++;
    if (r.answers.spendRM && r.answers.spendRM > 0 && r.answers.spendRM < 200) { spend += r.answers.spendRM; spendN++; }
  }
  const regulars = others.filter((r) => r.answers.often === "weekly" || r.answers.often === "monthly").length;
  // Leaves: says no to a pork-free menu, or would stop over a small taste change. Maybe: "maybe", or would come less often.
  const leave = others.filter((r) => r.answers.stayIfNoPork === "no" || r.answers.tasteChange === "stop").length;
  const maybe = others.filter((r) => !(r.answers.stayIfNoPork === "no" || r.answers.tasteChange === "stop") && (r.answers.stayIfNoPork === "maybe" || r.answers.tasteChange === "less")).length;
  const avg = spendN ? spend / spendN : 0;
  const res = summarise(
    { muslimTarget: muslims.length, nonMuslimTarget: others.length, payPerResponseRM: rewardRM, platformFeeShare: 0 },
    intent, regulars, leave, maybe, avg * muslims.length, ok.map((r) => r.answers.comment).filter((c) => c && c.trim().length > 3).slice(0, 12),
  );
  const paid = responses.filter((r) => r.status === "paid").length * rewardRM;
  return { ...res, isMock: false, costPaidRM: paid, insights: insightsFrom(ok.map((r) => r.answers)) };
}

const tally = (xs: (string | string[] | undefined)[]) => {
  const t: Record<string, number> = {};
  for (const x of xs) for (const v of Array.isArray(x) ? x : x ? [x] : []) t[v] = (t[v] ?? 0) + 1;
  return t;
};
const share = (n: number, d: number) => (d ? n / d : null);
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

/** Summarise the longer survey's extra questions. Works on real or simulated answers. */
export function insightsFrom(answers: Partial<Answers>[]): SurveyInsights {
  const m = answers.filter((a) => a.religion === "muslim");
  const o = answers.filter((a) => a.religion === "not-muslim");
  const ruled = m.filter((a) => a.halalRule);
  const willing = m.filter((a) => a.visits);
  return {
    porkFreeShare: share(ruled.filter((a) => a.halalRule === "pork-free" || a.halalRule === "muslim-owned").length + 0.5 * ruled.filter((a) => a.halalRule === "depends").length, ruled.length),
    visitsPerMonth: mean(willing.map((a) => VISIT_OPTIONS.find(([v]) => v === a.visits)?.[2] ?? 1)),
    partySize: mean(answers.filter((a) => a.party).map((a) => PARTY_OPTIONS.find(([v]) => v === a.party)?.[2] ?? 1)),
    mixedGroupShare: share(o.filter((a) => a.mixedGroup === "often" || a.mixedGroup === "sometimes").length, o.filter((a) => a.mixedGroup).length),
    tasteLessShare: share(o.filter((a) => a.tasteChange === "less").length, o.filter((a) => a.tasteChange).length),
    draws: tally(m.map((a) => a.draws)),
    meals: tally(answers.map((a) => a.meals)),
    how: tally(answers.map((a) => a.how)),
    halalRule: tally(m.map((a) => a.halalRule)),
    eatNow: tally(m.map((a) => a.eatNow)),
    muslims: m.length,
    nonMuslims: o.length,
  };
}
