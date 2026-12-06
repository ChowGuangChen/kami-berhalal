// Phase 4: paid market survey (MOCK responses for the demo) and the re-estimate it feeds. OWNER: chow.

import type { Range, SurveyInsights, SurveyResult, UpliftEstimate } from "@/lib/types";

const r = (low: number, likely: number, high: number): Range => ({ low, likely, high });

export const INTENT_LABELS = ["Very likely", "Likely", "Not sure", "Unlikely", "Very unlikely"];

export const SURVEY_QUESTIONS = [
  { who: "everyone", q: "Are you Muslim?", note: "Splits answers into the two groups the estimate needs." },
  { who: "everyone", q: "Your age", note: "Shows who the new customers would be." },
  { who: "everyone", q: "What brings you near {area}?", note: "Live, work, study or passing: who is really local." },
  { who: "everyone", q: "When do you eat out around here?", note: "Breakfast to supper: checks the meal times from phase 3." },
  { who: "everyone", q: "How do you usually get your food?", note: "Eat in, take away or delivery." },
  { who: "everyone", q: "How much do you usually spend on one meal for yourself?", note: "Six price bands: the bill of new customers." },
  { who: "everyone", q: "Who do you usually eat with?", note: "Group size per visit." },
  { who: "everyone", q: "How often do you eat at {name} now?", note: "Today's regular rate, to compare against." },
  { who: "Muslim", q: "Today, where do you eat?", note: "Logo only, Muslim-owned, or any pork-free place: decides whether pork-free without a certificate is enough." },
  { who: "Muslim", q: "When you want this kind of food, where do you get it now?", note: "Shows whether there is an unmet gap." },
  { who: "Muslim", q: "If {name} got the JAKIM halal logo, how likely are you to eat there at least once a month?", note: "Five answers, very likely to very unlikely." },
  { who: "Muslim", q: "How often do you think you'd go?", note: "Only for likely answers. Visits a month." },
  { who: "Muslim", q: "What would make you try it?", note: "Up to three: logo, Muslim staff, prices, delivery…" },
  { who: "non-Muslim", q: "What do you usually order at {name}?", note: "Pork dishes, a mix, or other." },
  { who: "non-Muslim", q: "If {name} stopped selling pork and alcohol, would you still eat there?", note: "How many regulars you lose." },
  { who: "non-Muslim", q: "If the taste of your usual dishes changed a little, you would…", note: "Same, less often, or stop." },
  { who: "non-Muslim", q: "Do you eat with Muslim friends or colleagues who can't come here now?", note: "Mixed groups who could start coming." },
  { who: "everyone", q: "Attention check, then anything else to add", note: "Careless answers are not paid." },
];

/** Which way phase 3 leans, and whether a survey could change the decision. */
export function surveyAdvice(monthlyNet: Range | null): { verdict: "run" | "optional" | "skip"; why: string } {
  if (!monthlyNet) return { verdict: "run", why: "There isn't enough data yet to tell whether certification pays." };
  if (monthlyNet.low > 0) return { verdict: "optional", why: "Even the low case pays, so a survey would only fine-tune the number." };
  if (monthlyNet.high < 0) return { verdict: "skip", why: "Even the high case loses money each month, so a survey is unlikely to change the answer." };
  return { verdict: "run", why: "The answer depends on how many Muslim customers actually come. That is exactly what a survey measures, for far less than certification costs." };
}

export interface SurveyPlan {
  muslimTarget: number;
  nonMuslimTarget: number;
  payPerResponseRM: number;
  platformFeeShare: number; // payout and recruitment fee on top of rewards
}

export function surveyCost(p: SurveyPlan) {
  const rewards = (p.muslimTarget + p.nonMuslimTarget) * p.payPerResponseRM;
  return { rewards, fee: rewards * p.platformFeeShare, total: rewards * (1 + p.platformFeeShare) };
}

// Small seeded random generator so the same plan gives the same mock answers.
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

const COMMENTS_MUSLIM = [
  "Would try if the certificate is displayed clearly at the front.",
  "My office lunch group would go if it's certified, we always look for the JAKIM logo.",
  "Char kuey teow halal version would be great, hard to find around here.",
  "Price matters more, there are many cheap mamak stalls nearby.",
  "Need to see Muslim staff in the kitchen before I trust it.",
  "Parking is difficult, I'd only come with Grab delivery.",
  "Students here want cheaper sets under RM 12.",
  "I already go to the halal food court nearby, not sure I'd switch.",
];
const COMMENTS_OTHER = [
  "I come for the char siu wantan mee, would miss it.",
  "Don't mind as long as the taste stays the same.",
  "Could bring my Malay colleagues for lunch then.",
  "Hope the prices don't go up after certification.",
];

/** MOCK: simulated answers for the demo. Real deployment would recruit and pay real respondents. */
export async function runMockSurvey(
  plan: SurveyPlan,
  ctx: { areaMuslimShare: number; halalShareNearby: number; nonHalalRevenueShare: number; avgBillRM: number },
): Promise<SurveyResult> {
  await new Promise((res) => setTimeout(res, 900));
  const rand = rng(plan.muslimTarget * 7919 + plan.nonMuslimTarget * 104729 + Math.round(ctx.areaMuslimShare * 1000));
  // Stated intent leans higher where halal options are scarce.
  const scarce = (1 - ctx.halalShareNearby) * 0.12;
  const probs = [0.18 + scarce, 0.3, 0.26, 0.15, 0.11 - scarce];
  const intent = [0, 0, 0, 0, 0];
  let spend = 0;
  for (let i = 0; i < plan.muslimTarget; i++) {
    let x = rand(), k = 0;
    while (k < 4 && x > probs[k]) x -= probs[k++];
    intent[k]++;
    spend += ctx.avgBillRM * (0.8 + rand() * 0.5);
  }
  let regulars = 0, leave = 0, maybe = 0;
  const leaveP = Math.min(0.4, ctx.nonHalalRevenueShare * 0.7);
  for (let i = 0; i < plan.nonMuslimTarget; i++) {
    if (rand() < 0.42) regulars++;
    const x = rand();
    if (x < leaveP) leave++;
    else if (x < leaveP + 0.12) maybe++;
  }
  const comments = [...COMMENTS_MUSLIM.slice(0, Math.min(8, 3 + Math.floor(plan.muslimTarget / 40))), ...COMMENTS_OTHER.slice(0, Math.min(4, 1 + Math.floor(plan.nonMuslimTarget / 30)))];
  return { ...summarise(plan, intent, regulars, leave, maybe, spend, comments), insights: mockInsights(plan, rand, ctx.halalShareNearby) };
}

function mockInsights(plan: SurveyPlan, rand: () => number, halalShareNearby: number): SurveyInsights {
  const nM = plan.muslimTarget, nO = plan.nonMuslimTarget, n = nM + nO;
  const split = (total: number, shares: Record<string, number>) => Object.fromEntries(Object.entries(shares).map(([k, p]) => [k, Math.round(total * p * (0.85 + rand() * 0.3))]));
  return {
    porkFreeShare: 0.22 + rand() * 0.08,
    visitsPerMonth: 1.6 + rand() * 0.4,
    partySize: 2.2 + rand() * 0.4,
    mixedGroupShare: 0.45 + rand() * 0.1,
    tasteLessShare: 0.15 + rand() * 0.05,
    draws: split(nM, { logo: 0.62, signature: 0.48, price: 0.44, staff: 0.3, delivery: 0.26, friends: 0.22, surau: 0.08 }),
    meals: split(n, { lunch: 0.78, dinner: 0.6, breakfast: 0.3, tea: 0.22, supper: 0.18 }),
    how: split(n, { "dine-in": 0.7, takeaway: 0.42, delivery: 0.35 }),
    halalRule: split(nM, { certified: 0.55, "muslim-owned": 0.18, "pork-free": 0.07, depends: 0.2 }),
    eatNow: split(nM, { "halal-nearby": 0.35 + halalShareNearby * 0.2, far: 0.2, home: 0.15, never: 0.3 - halalShareNearby * 0.2 }),
    muslims: nM,
    nonMuslims: nO,
  };
}

// Stated intent overstates behaviour. Common discount used in purchase-intent research: count 60% of
// "very likely" and 25% of "likely" (assumption, shown on the page).
export const INTENT_WEIGHTS = [0.6, 0.25, 0, 0, 0];
export const YEAR_ONE_RAMP = 0.75; // new regulars build up over the first year (assumption)

export function summarise(plan: SurveyPlan, intent: number[], regulars: number, leave: number, maybe: number, spend: number, comments: string[]): SurveyResult {
  const nM = intent.reduce((a, b) => a + b, 0);
  const nN = plan.nonMuslimTarget;
  const pM = nM ? intent.reduce((a, c, i) => a + c * INTENT_WEIGHTS[i], 0) / nM : 0; // Muslims who'd become monthly regulars
  const pN = nN ? Math.max(0.05, regulars / nN) : 0.4; // non-Muslims who are monthly regulars today
  const se = nM ? Math.sqrt((pM * (1 - pM)) / nM) : 0;
  const cap = (p: number) => Math.max(0, Math.min(1.2, (p / pN) * YEAR_ONE_RAMP));
  const lossLikely = nN ? (leave + maybe * 0.25) / nN : 0;
  const seL = nN ? Math.sqrt((lossLikely * (1 - lossLikely)) / nN) : 0;
  const cost = surveyCost(plan);
  return {
    responses: nM + nN,
    wouldVisitShare: pM,
    avgSpendRM: nM ? spend / nM : 0,
    costPaidRM: cost.total,
    isMock: true,
    muslimResponses: nM,
    nonMuslimResponses: nN,
    intent,
    regularRateNonMuslim: pN,
    impliedCapture: r(cap(pM - 1.96 * se), cap(pM), cap(pM + 1.96 * se)),
    porkLossShare: r(Math.max(0, lossLikely - 1.96 * seL), lossLikely, lossLikely + 1.96 * seL),
    comments,
  };
}

/** Re-run the phase 3 estimate with the survey's measured capture rate and spend instead of assumptions. */
export function adjustWithSurvey(uplift: UpliftEstimate, survey: SurveyResult | null): UpliftEstimate {
  if (!survey || !survey.impliedCapture || uplift.gapCustomers == null || !uplift.mixedRange) return uplift;
  const g = uplift.gapCustomers * (uplift.competitionFactor ?? 1);
  // Each new regular is one visit a month, unless the survey says they'd come more. Stated frequency overstates too,
  // so count half of anything above once a month, at most 2.5 visits.
  const vpm = survey.insights?.visitsPerMonth;
  const visits = vpm != null && (survey.insights?.muslims ?? 0) >= 10 ? Math.min(2.5, Math.max(1, 1 + 0.5 * (vpm - 1))) : 1;
  const c0 = survey.impliedCapture;
  const c = r(c0.low * visits, c0.likely * visits, c0.high * visits);
  const mixed = uplift.mixedRange;
  const cust = r(g * c.low + mixed.low, g * c.likely + mixed.likely, g * c.high + mixed.high);
  const billNew = survey.avgSpendRM || uplift.avgBillRM || 0;
  const billOld = uplift.avgBillRM ?? billNew;
  const rev = (k: keyof Range) => g * c[k] * billNew + mixed[k] * billOld;
  return {
    ...uplift,
    extraMonthlyCustomers: Math.round(cust.likely),
    extraMonthlyRevenueRM: rev("likely"),
    extraCustomersRange: cust,
    extraRevenueRange: r(rev("low"), rev("likely"), rev("high")),
    captureUsed: c0,
    confidence: (survey.muslimResponses ?? 0) >= 100 ? "high" : "medium",
    source: "location + survey",
  };
}
