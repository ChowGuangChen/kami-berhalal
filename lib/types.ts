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
  // Filled by the shop-name lookup (Google Places + Gemini). Optional so older saved profiles still load.
  lat?: number | null;
  lon?: number | null;
  placeId?: string | null;
  priceLevel?: number | null; // Google: 1 = $ … 4 = $$$$
  rating?: number | null;
  reviews?: number | null;
  phone?: string | null;
  website?: string | null;
  servesAlcohol?: boolean | null; // Google: serves beer or wine
  servesPork?: boolean | null; // Gemini guess, or the owner
  cuisine?: string | null; // Google's label, e.g. "Chinese Restaurant"
  sources?: Record<string, "google" | "gemini" | "you">; // where each field came from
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

/** Low / likely / high estimate. */
export interface Range {
  low: number;
  likely: number;
  high: number;
}

export interface CostLine {
  label: string;
  kind: "one-off" | "monthly";
  amountRM: Range;
  basis: string; // how the number was worked out
  sourceUrl?: string;
}

export interface CertificationCost {
  applicationFeeRM: number;
  switchingCostRM: number; // from the cost optimisation module
  extraMonthlyOpsRM: number;
  timeWeeks: number;
  // Detail (phase 2). Optional so older saved results still load.
  lines?: CostLine[];
  upfrontRM?: Range; // switching + fees + transition loss
  monthlyRM?: Range; // extra running cost after certification
  timeWeeksRange?: Range;
  transitionLossRM?: Range; // profit lost between dropping non-halal items and getting the certificate
  switchingIsStub?: boolean;
}

export interface UpliftEstimate {
  muslimPopulationShare: number; // 0..1
  nearbyHalalCompetitors: number;
  extraMonthlyCustomers: number;
  extraMonthlyRevenueRM: number;
  confidence: "low" | "medium" | "high";
  // Detail (phase 3). Optional so older saved results still load.
  areaLabel?: string;
  halalShareNearby?: number; // 0..1, share of nearby food places that are halal
  extraCustomersRange?: Range;
  extraRevenueRange?: Range;
  steps?: { label: string; value: string; note?: string }[]; // the working, shown to the owner
  gapCustomers?: number; // Muslim customers short of a fair share
  competitionFactor?: number;
  captureUsed?: Range;
  mixedRange?: Range;
  avgBillRM?: number;
  source?: "location" | "location + survey" | "gemini";
  method?: "peers" | "formula"; // peers = how busy nearby halal vs non-halal places of the same food are
  peerRatio?: number;
  tasteLossRange?: Range; // non-Muslim customers lost a month because the food tastes different
  cuisineGroup?: string;
}

export interface SurveyResult {
  responses: number;
  wouldVisitShare: number; // 0..1
  avgSpendRM: number;
  costPaidRM: number;
  // Detail (phase 4). Optional so older saved results still load.
  isMock?: boolean;
  muslimResponses?: number;
  nonMuslimResponses?: number;
  intent?: number[]; // Muslim answers to "would you eat there at least monthly if certified", very likely .. very unlikely
  regularRateNonMuslim?: number; // share of non-Muslim respondents who eat there at least monthly today
  impliedCapture?: Range; // replaces the phase 3 year-one capture assumption
  porkLossShare?: Range; // non-Muslim regulars who say they would stop coming
  comments?: string[];
  insights?: SurveyInsights;
}

/** What the longer survey adds: who would come, how often, and what would bring them. Counts by option id. */
export interface SurveyInsights {
  porkFreeShare: number | null; // Muslims who'd eat at a pork-free shop without the JAKIM logo
  visitsPerMonth: number | null; // Muslims who said likely: how often they'd come
  partySize: number | null; // people per visit
  mixedGroupShare: number | null; // non-Muslims who eat with Muslims who can't come now
  tasteLessShare: number | null; // non-Muslims who'd come less often if the taste changed
  draws: Record<string, number>;
  meals: Record<string, number>;
  how: Record<string, number>;
  halalRule: Record<string, number>;
  eatNow: Record<string, number>;
  muslims: number;
  nonMuslims: number;
}

/** Phase 1: extra facts the viability estimate needs, beyond the shared profile. */
export interface ViabilityInputs {
  daysOpenPerWeek: number | null;
  customersPerDay: number | null; // average paying customers (bills) per day
  avgSpendRM: number | null; // average bill per customer
  grossMarginShare: number | null; // 0..1, share of each sale left after food and packaging cost
  muslimCustomerShareNow: number | null; // 0..1, owner's guess of today's customer mix
  servesPork: boolean;
  servesAlcohol: boolean;
  nonHalalRevenueShare: number | null; // 0..1, share of sales from pork, lard or alcohol items that must go
  loyalCustomerLossShare: number | null; // 0..1, share of today's customers who may leave if the menu changes
  substitutionShare?: number | null; // 0..1, of sales from dropped dishes, the share customers who stay spend on other dishes instead
}

export interface ViabilityResult {
  inputs?: ViabilityInputs | null;
  certification: CertificationCost | null;
  uplift: UpliftEstimate | null;
  survey: SurveyResult | null;
  updatedAt: string;
}
