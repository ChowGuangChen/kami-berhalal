// Shared money helpers used by both modules.

export const rm = (n: number | null | undefined) =>
  n == null || Number.isNaN(n) ? "–" : "RM " + Math.round(n).toLocaleString("en-MY");

export interface RoiSummary {
  upfrontCostRM: number;
  extraMonthlyProfitRM: number;
  paybackMonths: number | null; // null when the change never pays back
  firstYearRoi: number | null; // e.g. 0.35 = 35%
}

/**
 * Cost vs return of going halal.
 * upfront = switching cost (module A) + certification fees.
 * extraMonthlyProfit = extra revenue × margin − extra monthly running cost.
 */
export function roi(
  upfrontCostRM: number,
  extraMonthlyRevenueRM: number,
  marginShare: number,
  extraMonthlyOpsRM: number,
): RoiSummary {
  const extraMonthlyProfitRM = extraMonthlyRevenueRM * marginShare - extraMonthlyOpsRM;
  const paybackMonths = extraMonthlyProfitRM > 0 ? upfrontCostRM / extraMonthlyProfitRM : null;
  const firstYearRoi = upfrontCostRM > 0 ? (extraMonthlyProfitRM * 12 - upfrontCostRM) / upfrontCostRM : null;
  return { upfrontCostRM, extraMonthlyProfitRM, paybackMonths, firstYearRoi };
}
