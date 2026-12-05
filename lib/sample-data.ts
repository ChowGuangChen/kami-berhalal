import type { BusinessProfile, CostOptimisationResult } from "./types";

// Fictional sample business for the demo. All names are made up.
export const SAMPLE_PROFILE: BusinessProfile = {
  name: "Restoran Sedap Selalu (sample)",
  type: "restaurant",
  state: "Selangor",
  district: "Petaling Jaya",
  address: "Jalan Contoh 1/1, Petaling Jaya",
  openingHours: "Mon–Sat, 11:00–22:00",
  seats: 40,
  menuItems: ["Char kuey teow", "Chicken rice", "Wantan mee", "Fried rice", "Teh tarik"],
  monthlyRevenueRM: 45000,
  monthlyExpensesRM: 38000,
  availableBudgetRM: 15000,
  employees: [
    { id: "e1", name: "Sample Cook A", role: "Head cook", isMuslim: false, hasHalalTraining: false },
    { id: "e2", name: "Sample Cook B", role: "Kitchen helper", isMuslim: true, hasHalalTraining: false },
    { id: "e3", name: "Sample Staff C", role: "Cashier", isMuslim: true, hasHalalTraining: false },
  ],
  notes: "",
  updatedAt: null,
};

export const EMPTY_PROFILE: BusinessProfile = {
  name: "",
  type: "restaurant",
  state: "",
  district: "",
  address: "",
  openingHours: "",
  seats: null,
  menuItems: [],
  monthlyRevenueRM: null,
  monthlyExpensesRM: null,
  availableBudgetRM: null,
  employees: [],
  notes: "",
  updatedAt: null,
};

// Placeholder result so the viability module can be built before module A is done.
// TODO(teammate): replace with the real output of modules/cost/logic.ts.
export const STUB_COST_RESULT: CostOptimisationResult = {
  gaps: [],
  options: [],
  chosenOptionIds: [],
  roadmap: [],
  totalSwitchingCostRM: 8000,
  totalTimeWeeks: 12,
  isStub: true,
  updatedAt: new Date(0).toISOString(),
};

export const MALAYSIAN_STATES = [
  "Johor", "Kedah", "Kelantan", "Melaka", "Negeri Sembilan", "Pahang", "Perak", "Perlis",
  "Pulau Pinang", "Sabah", "Sarawak", "Selangor", "Terengganu",
  "W.P. Kuala Lumpur", "W.P. Labuan", "W.P. Putrajaya",
];
