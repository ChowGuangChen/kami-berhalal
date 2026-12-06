// Final step: cost vs return for three options, with ranges and the assumption that swings it most. OWNER: chow.

import { roi } from "@/lib/finance";
import type { CertificationCost, Range, SurveyResult, UpliftEstimate, ViabilityInputs } from "@/lib/types";
import type { BusinessFacts } from "./business";
import { adjustWithSurvey } from "./logic";

const r = (low: number, likely: number, high: number): Range => ({ low, likely, high });

export interface OptionResult {
  id: "stay" | "pork-free" | "certified";
  title: string;
  upfrontRM: Range;
  monthlyGainRM: Range; // extra gross profit from new customers
  monthlyLossRM: Range; // profit lost from dropped dishes and regulars who leave
  monthlyCostRM: Range; // extra running cost
  monthlyNetRM: Range;
  paybackMonths: number | null; // likely case
  paybackRange: [number | null, number | null]; // best, worst
  firstYearRoi: number | null; // likely case
  firstYearNetRM: Range; // 12 × net − upfront
  notes: string[];
}

export interface Verdict {
  options: OptionResult[];
  best: OptionResult;
  label: "Worth it" | "Likely worth it" | "Borderline" | "Not worth it";
  headline: string;
  breakEvenLossShare: number | null; // regulars lost (0..1) at which certification just breaks even
  breakEvenCapture: number | null; // share of the gap won at which it breaks even
  swing: { name: string; low: number; high: number }[]; // effect on monthly net, largest first
  usedSurvey: boolean;
}

export const PORK_FREE_SHARE = 0.25; // assumption: share of the certified Muslim uplift a pork-free, uncertified shop gets
export const PORK_FREE_SWITCH_SHARE = 0.3; // assumption: share of the switching cost still needed (new menu, utensils)

export function computeVerdict(
  facts: BusinessFacts,
  inputs: ViabilityInputs,
  cert: CertificationCost,
  upliftIn: UpliftEstimate,
  survey: SurveyResult | null,
): Verdict {
  const uplift = adjustWithSurvey(upliftIn, survey);
  const m = facts.grossMarginShare;
  const rev = facts.monthlyRevenueRM ?? 0;
  const dropped = facts.revenueToReplaceRM;

  // Regulars who leave: the owner's guess, or the survey's measured range.
  const guess = inputs.loyalCustomerLossShare ?? 0;
  const loss: Range = survey?.porkLossShare ?? r(guess * 0.5, guess, Math.min(1, guess * 2 + 0.02));
  const lossProfit = (share: number) => (dropped + Math.max(0, rev - dropped) * share) * m;
  const lostR = r(lossProfit(loss.low), lossProfit(loss.likely), lossProfit(loss.high));

  const upR = uplift.extraRevenueRange ?? r(uplift.extraMonthlyRevenueRM, uplift.extraMonthlyRevenueRM, uplift.extraMonthlyRevenueRM);
  const gainR = r(upR.low * m, upR.likely * m, upR.high * m);
  const opsR = cert.monthlyRM ?? r(cert.extraMonthlyOpsRM, cert.extraMonthlyOpsRM, cert.extraMonthlyOpsRM);
  const surveyCost = survey?.costPaidRM ?? 0;
  const upCert = cert.upfrontRM ?? r(cert.switchingCostRM + cert.applicationFeeRM, cert.switchingCostRM + cert.applicationFeeRM, cert.switchingCostRM + cert.applicationFeeRM);

  const certified = build("certified", "Get JAKIM certified", r(upCert.low + surveyCost, upCert.likely + surveyCost, upCert.high + surveyCost), gainR, lostR, opsR, [
    `Includes ${rmS(cert.transitionLossRM?.likely ?? 0)} of profit lost while waiting for JAKIM${surveyCost ? ` and the ${rmS(surveyCost)} survey` : ""}.`,
  ]);

  // Pork-free without a certificate: no fees or halal staffing, but most Muslim diners still won't come.
  const newMuslimRev = (k: keyof Range) => Math.max(0, upR[k] - (uplift.mixedRange?.[k] ?? 0) * (uplift.avgBillRM ?? 0));
  // The survey asks Muslims whether they'd eat at a pork-free shop without the logo; use that when there is one.
  const pfShare = survey?.insights?.porkFreeShare != null && survey.insights.muslims >= 10 ? Math.min(0.8, Math.max(0.05, survey.insights.porkFreeShare)) : PORK_FREE_SHARE;
  const pfGain = r(newMuslimRev("low") * pfShare * m, newMuslimRev("likely") * pfShare * m, newMuslimRev("high") * pfShare * m);
  const sw = cert.switchingCostRM * PORK_FREE_SWITCH_SHARE;
  const porkFree = build("pork-free", "Go pork-free, no certificate", r(sw * 0.6, sw, sw * 1.6), pfGain, lostR, r(0, 0, 0), [
    `${pfShare === PORK_FREE_SHARE ? "Assumes" : "From the survey,"} a pork-free shop without the JAKIM logo wins ${Math.round(pfShare * 100)}% of the Muslim customers a certified one would, and needs ${Math.round(PORK_FREE_SWITCH_SHARE * 100)}% of the switching cost.`,
  ]);

  const stay = build("stay", "Stay as you are", r(0, 0, 0), r(0, 0, 0), r(0, 0, 0), r(0, 0, 0), ["No change, no risk, no new customers."]);

  const options = [stay, porkFree, certified];
  const best = [...options].sort((a, b) => b.firstYearNetRM.likely + b.monthlyNetRM.likely * 12 - (a.firstYearNetRM.likely + a.monthlyNetRM.likely * 12))[0];

  const c = certified;
  const label: Verdict["label"] =
    c.monthlyNetRM.likely <= 0 ? "Not worth it" :
    c.monthlyNetRM.low > 0 && (c.paybackMonths ?? 99) <= 12 ? "Worth it" :
    (c.paybackMonths ?? 99) <= 24 && c.monthlyNetRM.low > -c.monthlyNetRM.likely ? "Likely worth it" : "Borderline";

  // Break-even points for the two biggest unknowns.
  const netAt = (lossShare: number, gain: number) => gain - lossProfit(lossShare) - opsR.likely;
  const perLoss = Math.max(0, rev - dropped) * m;
  const breakEvenLossShare = perLoss > 0 ? (gainR.likely - dropped * m - opsR.likely) / perLoss : null;
  const g = (uplift.gapCustomers ?? 0) * (uplift.competitionFactor ?? 1) * (uplift.avgBillRM ?? 0) * m;
  const mixedGain = (uplift.mixedRange?.likely ?? 0) * (uplift.avgBillRM ?? 0) * m;
  const breakEvenCapture = g > 0 ? (lostR.likely + opsR.likely - mixedGain) / g : null;

  const base = c.monthlyNetRM.likely;
  const swing = [
    { name: survey ? "Muslim customers won (survey range)" : "Muslim customers won (assumed range)", low: gainR.low - lostR.likely - opsR.likely - base, high: gainR.high - lostR.likely - opsR.likely - base },
    { name: survey ? "Regulars who leave (survey range)" : "Regulars who leave (your guess, halved to doubled)", low: netAt(loss.high, gainR.likely) - base, high: netAt(loss.low, gainR.likely) - base },
    { name: "Extra running cost", low: gainR.likely - lostR.likely - opsR.high - base, high: gainR.likely - lostR.likely - opsR.low - base },
  ].sort((a, b) => b.high - b.low - (a.high - a.low));

  const headline =
    best.id === "certified" ? `Certification pays back in about ${fmtMonths(c.paybackMonths)}.` :
    best.id === "pork-free" ? "Going pork-free without a certificate does better than full certification here." :
    "Neither change pays: the profit lost from dropped dishes and regulars is bigger than the new customers bring.";

  return { options, best, label, headline, breakEvenLossShare, breakEvenCapture, swing, usedSurvey: !!survey };
}

function build(id: OptionResult["id"], title: string, upfront: Range, gain: Range, lost: Range, cost: Range, notes: string[]): OptionResult {
  const net = r(gain.low - lost.high - cost.high, gain.likely - lost.likely - cost.likely, gain.high - lost.low - cost.low);
  const likely = roi(upfront.likely, 0, 0, -net.likely); // reuse shared roi(): extra profit = net
  const pb = (u: number, n: number) => (n > 0 ? u / n : null);
  return {
    id,
    title,
    upfrontRM: upfront,
    monthlyGainRM: gain,
    monthlyLossRM: lost,
    monthlyCostRM: cost,
    monthlyNetRM: net,
    paybackMonths: id === "stay" || net.likely <= 0 ? null : likely.paybackMonths,
    paybackRange: [pb(upfront.low, net.high), pb(upfront.high, net.low)],
    firstYearRoi: id === "stay" || net.likely <= 0 ? null : likely.firstYearRoi,
    firstYearNetRM: r(net.low * 12 - upfront.high, net.likely * 12 - upfront.likely, net.high * 12 - upfront.low),
    notes,
  };
}

export function fmtMonths(m: number | null) {
  if (m == null) return "never";
  if (m < 1) return "under a month";
  return m > 60 ? "over 5 years" : `${Math.round(m)} months`;
}

function rmS(n: number) {
  return "RM " + Math.round(n).toLocaleString("en-MY");
}
