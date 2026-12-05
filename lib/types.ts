// Shared data model. Both modules read and write through these types.
// Change a shared type only after telling the other person: both modules depend on it.

export type BusinessType = "restaurant" | "cafe" | "food-stall" | "bakery" | "catering" | "other";

export interface Employee {
  // Demo data only: use fake names. Never put real staff details in the demo.
  id: string;
  name: string;
  role: string;
  isMuslim: boolean | null;
  hasHalalTraining: boolean;
}

export interface BusinessProfile {
  name: string;
  type: BusinessType;
  state: string; // Malaysian state, e.g. "Selangor"
  district: string; // e.g. "Petaling Jaya"
  address: string;
  openingHours: string;
  seats: number | null;
  menuItems: string[]; // one dish per entry
  monthlyRevenueRM: number | null;
  monthlyExpensesRM: number | null;
  availableBudgetRM: number | null; // budget for going halal
  employees: Employee[];
  notes: string;
  updatedAt: string | null;
}

// ---------- Module A: cost optimisation (teammate) ----------

export interface UploadedFile {
  id: string;
  kind: "menu" | "ingredient-label" | "supplier-invoice" | "kitchen-photo" | "other";
  fileName: string;
}

export interface ComplianceGap {
  id: string;
  requirement: string; // the JAKIM requirement, in plain words
  area: "ingredients" | "suppliers" | "kitchen" | "staff" | "documentation" | "premises";
  status: "missing" | "partial" | "met";
  evidence: string;
}

export interface FixOption {
  id: string;
  gapId: string;
  description: string;
  costRM: number;
  timeWeeks: number;
}

export interface RoadmapItem {
  order: number;
  action: string;
  costRM: number;
  dueWeek: number;
  done: boolean;
}

export interface CostOptimisationResult {
  gaps: ComplianceGap[];
  options: FixOption[];
  chosenOptionIds: string[];
  roadmap: RoadmapItem[];
  totalSwitchingCostRM: number; // read by the viability module
  totalTimeWeeks: number; // read by the viability module
  isStub: boolean; // true while the numbers are placeholders
  updatedAt: string;
}

// ---------- Module B: viability (chow) ----------

export interface CertificationCost {
  applicationFeeRM: number;
  switchingCostRM: number; // from the cost optimisation module
  extraMonthlyOpsRM: number;
  timeWeeks: number;
}

export interface UpliftEstimate {
  muslimPopulationShare: number; // 0..1
  nearbyHalalCompetitors: number;
  extraMonthlyCustomers: number;
  extraMonthlyRevenueRM: number;
  confidence: "low" | "medium" | "high";
}

export interface SurveyResult {
  responses: number;
  wouldVisitShare: number; // 0..1
  avgSpendRM: number;
  costPaidRM: number;
}

export interface ViabilityResult {
  certification: CertificationCost | null;
  uplift: UpliftEstimate | null;
  survey: SurveyResult | null;
  updatedAt: string;
}
