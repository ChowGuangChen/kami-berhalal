// Module A: halal cost optimisation. OWNER: teammate.
// Every function here is a STUB that returns placeholder data with the right shape,
// so the UI and the viability module work end to end. Replace the bodies, keep the signatures
// (or update the callers in modules/cost/components/ if you change them).

import type {
  BusinessProfile,
  ComplianceGap,
  CostOptimisationResult,
  FixOption,
  RoadmapItem,
  UploadedFile,
} from "@/lib/types";

/** Step 1. Turn the profile + uploads into what the gap analysis needs. */
export function understandBusiness(profile: BusinessProfile, uploads: UploadedFile[]) {
  // TODO: extract ingredients from labels/invoices, read kitchen photos, etc. (AI via lib/ai.ts)
  return {
    menuItems: profile.menuItems,
    staffCount: profile.employees.length,
    uploadsCount: uploads.length,
  };
}

/** Step 2. Compare the business against JAKIM requirements. */
export async function analyseGaps(profile: BusinessProfile, uploads: UploadedFile[]): Promise<ComplianceGap[]> {
  void profile;
  void uploads;
  // TODO: real requirement list (data/jakim-requirements.json) + AI cross-check.
  // Placeholder requirements below are NOT confirmed JAKIM rules.
  return [
    { id: "g1", requirement: "All ingredients from halal-certified suppliers (placeholder)", area: "suppliers", status: "partial", evidence: "Some invoices show non-certified suppliers" },
    { id: "g2", requirement: "Dedicated halal kitchen utensils (placeholder)", area: "kitchen", status: "missing", evidence: "No evidence uploaded" },
    { id: "g3", requirement: "Muslim staff in the kitchen (placeholder)", area: "staff", status: "met", evidence: "Profile lists Muslim kitchen staff" },
    { id: "g4", requirement: "Staff halal awareness training (placeholder)", area: "staff", status: "missing", evidence: "No training records" },
  ];
}

/** Step 3. Several ways to fix each gap, with cost and time. */
export function generateOptions(gaps: ComplianceGap[]): FixOption[] {
  // TODO: real alternatives and prices.
  return gaps
    .filter((g) => g.status !== "met")
    .flatMap((g) => [
      { id: `${g.id}-a`, gapId: g.id, description: `Cheaper fix for: ${g.requirement}`, costRM: 1500, timeWeeks: 6 },
      { id: `${g.id}-b`, gapId: g.id, description: `Faster fix for: ${g.requirement}`, costRM: 3000, timeWeeks: 2 },
    ]);
}

/** Step 4. Pick the cheapest combination that fixes every gap within budget. */
export function optimise(options: FixOption[], budgetRM: number | null): { chosen: FixOption[]; totalRM: number; weeks: number } {
  void budgetRM;
  // TODO: real optimisation (budget, deadlines, dependencies). Stub: cheapest option per gap.
  const best = new Map<string, FixOption>();
  for (const o of options) {
    const cur = best.get(o.gapId);
    if (!cur || o.costRM < cur.costRM) best.set(o.gapId, o);
  }
  const chosen = [...best.values()];
  return {
    chosen,
    totalRM: chosen.reduce((s, o) => s + o.costRM, 0),
    weeks: Math.max(0, ...chosen.map((o) => o.timeWeeks)),
  };
}

/** Step 5. Ordered action plan. */
export function buildRoadmap(chosen: FixOption[]): RoadmapItem[] {
  // TODO: priorities, documentation drafts, outstanding requirements.
  return chosen.map((o, i) => ({ order: i + 1, action: o.description, costRM: o.costRM, dueWeek: o.timeWeeks, done: false }));
}

export function emptyCostResult(): CostOptimisationResult {
  return {
    gaps: [],
    options: [],
    chosenOptionIds: [],
    roadmap: [],
    totalSwitchingCostRM: 0,
    totalTimeWeeks: 0,
    isStub: true,
    updatedAt: "", // set when saved
  };
}
