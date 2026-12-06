// Phase 2: what certification costs, what it adds to monthly running costs, and how long it takes. OWNER: chow.
// One-off fixes (new utensils, sertu cleansing, training, supplier changes) come from module A's switching cost,
// so they are not counted again here.

import type { BusinessProfile, CertificationCost, CostLine, CostOptimisationResult, Range } from "@/lib/types";
import type { BusinessFacts } from "./business";

export const SOURCES = {
  fees: "https://mishu.my/blog/business-licenses/apply-halal-restaurant/",
  feesNews: "https://www.malaymail.com/news/malaysia/2024/09/20/want-to-get-a-halal-certificate-in-malaysia-heres-how-much-it-costs-and-how-long-it-takes/151066",
  fifteenDays: "https://thestar.com.my/news/nation/2024/10/19/halal-application-procedure-shortened-to-15-days-says-zahid",
  minWage: "https://www.thestar.com.my/news/nation/2025/02/01/new-rm1700-minimum-wage-takes-effect-today",
};

export const r = (low: number, likely: number, high: number): Range => ({ low, likely, high });
const add = (...rs: Range[]): Range => rs.reduce((a, b) => r(a.low + b.low, a.likely + b.likely, a.high + b.high), r(0, 0, 0));
const scale = (x: Range, k: number): Range => r(x.low * k, x.likely * k, x.high * k);

export interface CertOptions {
  shiftsPerDay: number; // JAKIM wants a Muslim Malaysian worker present on every shift
  supervisorAllowanceRM: number; // extra pay for the staff member who acts as Halal Supervisor
  supplierPremiumPct: number; // how much more halal-certified ingredients cost, % of food cost
}

/** Guess shifts from opening hours like "11:00–22:00": more than 10 hours open means two shifts. */
export function guessShifts(openingHours: string): number {
  const m = openingHours.match(/(\d{1,2})[:.](\d{2})\s*[–-]\s*(\d{1,2})[:.](\d{2})/);
  if (!m) return 1;
  const open = +m[1] + +m[2] / 60;
  let close = +m[3] + +m[4] / 60;
  if (close <= open) close += 24;
  return close - open > 10 ? 2 : 1;
}

export function defaultCertOptions(profile: BusinessProfile): CertOptions {
  return { shiftsPerDay: guessShifts(profile.openingHours), supervisorAllowanceRM: 150, supplierPremiumPct: 3 };
}

// JAKIM fee schedule (MPPHM 2020, as summarised in SOURCES.fees): RM 20 processing for local firms,
// RM 100 certification for food premises (restaurant, cafe, bakery, kiosk, stall); catering RM 100 / 400 / 700
// for small / medium / large. Food premises certificates last 2 years.
function jakimFeeRM(profile: BusinessProfile, f: BusinessFacts): { fee: number; basis: string } {
  if (profile.type === "catering") {
    const fee = f.size === "large" ? 700 : f.size === "medium" ? 400 : 100;
    return { fee, basis: `catering, ${f.size ?? "small"} band` };
  }
  return { fee: 100, basis: "food premises flat fee" };
}

const EMPLOYER_ON_COST = 1.15; // EPF 13% + SOCSO and EIS about 2%
const MIN_WAGE = 1700;

export function estimateCertification(
  profile: BusinessProfile,
  facts: BusinessFacts,
  switching: CostOptimisationResult,
  opt: CertOptions,
): CertificationCost {
  const lines: CostLine[] = [];
  const sw = switching.totalSwitchingCostRM;

  // ----- one-off -----
  lines.push({
    label: "Switching to halal operations",
    kind: "one-off",
    amountRM: switching.isStub ? r(sw * 0.6, sw, sw * 1.6) : r(sw * 0.9, sw, sw * 1.2),
    basis: switching.isStub
      ? "Placeholder until “Cost to go halal” runs. Wide range because it is a guess."
      : "Lowest-cost plan from “Cost to go halal”, ±10–20%.",
  });
  const { fee, basis } = jakimFeeRM(profile, facts);
  const jakim = fee + 20;
  lines.push({
    label: "JAKIM processing and certificate fee",
    kind: "one-off",
    amountRM: r(jakim, jakim, jakim + 200),
    basis: `RM 20 processing + RM ${fee} (${basis}). High case adds one RM 200 menu-addition fee.`,
    sourceUrl: SOURCES.fees,
  });

  // ----- time -----
  // JAKIM: 15 working days (2024 target) to 30 days (client charter); +14 working days if a non-conformance must be fixed.
  const jakimWeeks = r(3, 6, 10);
  const fixWeeks = switching.totalTimeWeeks;
  const timeWeeksRange = r(fixWeeks * 0.8 + jakimWeeks.low, fixWeeks + jakimWeeks.likely, fixWeeks * 1.3 + jakimWeeks.high);

  // Non-halal items must be off the menu before the audit, so their profit (and any regulars who leave) is lost
  // while the application is processed, before halal customers arrive.
  const monthlyProfitAtRisk = facts.revenueAtRiskRM * facts.grossMarginShare;
  const transitionLossRM = scale(jakimWeeks, monthlyProfitAtRisk / 4.33);
  if (monthlyProfitAtRisk > 0)
    lines.push({
      label: "Profit lost while waiting for the certificate",
      kind: "one-off",
      amountRM: transitionLossRM,
      basis: `${rmPlain(monthlyProfitAtRisk)}/month of profit at risk (step 1) × ${jakimWeeks.low}–${jakimWeeks.high} weeks of JAKIM processing.`,
      sourceUrl: SOURCES.fifteenDays,
    });

  // ----- monthly -----
  const hires = Math.max(0, opt.shiftsPerDay - facts.muslimStaff);
  if (hires > 0)
    lines.push({
      label: `Muslim staff to cover every shift (${hires} more)`,
      kind: "monthly",
      amountRM: r(hires * MIN_WAGE * 0.5, hires * MIN_WAGE * EMPLOYER_ON_COST, hires * 2300 * EMPLOYER_ON_COST),
      basis: `JAKIM needs a Muslim Malaysian worker on every shift. You have ${facts.muslimStaff} for ${opt.shiftsPerDay} shift(s). Low: part-time cover. Likely: RM 1,700 minimum wage + 15% EPF/SOCSO.`,
      sourceUrl: SOURCES.minWage,
    });
  else
    lines.push({
      label: "Muslim staff on every shift",
      kind: "monthly",
      amountRM: r(0, 0, 0),
      basis: `Already met: ${facts.muslimStaff} Muslim staff for ${opt.shiftsPerDay} shift(s). Rosters must keep one on every shift.`,
    });
  const a = opt.supervisorAllowanceRM;
  lines.push({
    label: "Halal Supervisor allowance",
    kind: "monthly",
    amountRM: r(a * 0.5, a, a * 2),
    basis: "A Muslim staff member runs the internal halal control system (records, supplier certificates). Your allowance; assumption.",
  });
  const foodCost = (facts.monthlyRevenueRM ?? 0) * (1 - facts.grossMarginShare);
  const p = opt.supplierPremiumPct / 100;
  lines.push({
    label: "Pricier halal-certified ingredients",
    kind: "monthly",
    amountRM: r(foodCost * p * 0.3, foodCost * p, foodCost * p * 2),
    basis: `${opt.supplierPremiumPct}% on a food cost of ${rmPlain(foodCost)}/month. Assumption: many staples are already certified, so it is often less.`,
  });
  lines.push({
    label: "Renewal set-aside",
    kind: "monthly",
    amountRM: r(jakim / 24, jakim / 24, (jakim + 200) / 24),
    basis: "Certificate lasts 2 years; fee spread over 24 months.",
    sourceUrl: SOURCES.feesNews,
  });

  const sum = (kind: CostLine["kind"]) => add(...lines.filter((l) => l.kind === kind).map((l) => l.amountRM));
  const upfrontRM = sum("one-off");
  const monthlyRM = sum("monthly");

  return {
    applicationFeeRM: jakim,
    switchingCostRM: sw,
    extraMonthlyOpsRM: monthlyRM.likely,
    timeWeeks: Math.round(timeWeeksRange.likely),
    lines,
    upfrontRM,
    monthlyRM,
    timeWeeksRange,
    transitionLossRM: monthlyProfitAtRisk > 0 ? transitionLossRM : r(0, 0, 0),
    switchingIsStub: switching.isStub,
  };
}

function rmPlain(n: number) {
  return "RM " + Math.round(n).toLocaleString("en-MY");
}
