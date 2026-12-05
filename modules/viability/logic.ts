// Module B: is halal certification worth it? OWNER: chow.
// Every function is a STUB with placeholder numbers (not confirmed). Replace the bodies, keep the signatures.

import type { BusinessProfile, CertificationCost, CostOptimisationResult, SurveyResult, UpliftEstimate } from "@/lib/types";

/** Phase 2. Cost, extra running cost and time to get certified. */
export function estimateCertification(profile: BusinessProfile, switching: CostOptimisationResult): CertificationCost {
  void profile;
  // TODO: real JAKIM/MYeHALAL fee schedule by business size and type. Placeholder values below.
  return {
    applicationFeeRM: 500, // placeholder
    switchingCostRM: switching.totalSwitchingCostRM, // from module A
    extraMonthlyOpsRM: 300, // placeholder: e.g. pricier certified suppliers, renewal set-aside
    timeWeeks: switching.totalTimeWeeks + 8, // placeholder: fixes + application processing
  };
}

export interface LocationInputs {
  muslimPopulationShare: number; // 0..1, from census data for the district
  nearbyHalalCompetitors: number;
  footTrafficPerDay: number;
}

/** Phase 3. Expected extra customers and revenue after certification. */
export function estimateUplift(profile: BusinessProfile, loc: LocationInputs): UpliftEstimate {
  // TODO: real model (census data per district, competitor density from maps data, AI explanation).
  // Placeholder formula so the page shows something sensible.
  const avgSpend = 15;
  const newShare = loc.muslimPopulationShare * 0.3 / (1 + loc.nearbyHalalCompetitors / 5);
  const extraMonthlyCustomers = Math.round(loc.footTrafficPerDay * 26 * newShare * 0.05);
  void profile;
  return {
    muslimPopulationShare: loc.muslimPopulationShare,
    nearbyHalalCompetitors: loc.nearbyHalalCompetitors,
    extraMonthlyCustomers,
    extraMonthlyRevenueRM: extraMonthlyCustomers * avgSpend,
    confidence: "low",
  };
}

/** Phase 4. Paid survey of the target market. MOCK for the demo. */
export async function runMockSurvey(targetResponses: number, payPerResponseRM: number): Promise<SurveyResult> {
  // TODO: real survey distribution and payouts. Mock answers only.
  await new Promise((r) => setTimeout(r, 400));
  return {
    responses: targetResponses,
    wouldVisitShare: 0.42,
    avgSpendRM: 17,
    costPaidRM: targetResponses * payPerResponseRM,
  };
}

/** Blend the location estimate with survey evidence. */
export function adjustWithSurvey(uplift: UpliftEstimate, survey: SurveyResult | null): UpliftEstimate {
  if (!survey) return uplift;
  // TODO: proper weighting. Stub: scale by survey interest vs a 0.3 baseline.
  const factor = survey.wouldVisitShare / 0.3;
  const extraMonthlyCustomers = Math.round(uplift.extraMonthlyCustomers * factor);
  return {
    ...uplift,
    extraMonthlyCustomers,
    extraMonthlyRevenueRM: extraMonthlyCustomers * survey.avgSpendRM,
    confidence: survey.responses >= 100 ? "medium" : "low",
  };
}
