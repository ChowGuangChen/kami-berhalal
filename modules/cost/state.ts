"use client";

// Working state for "Cost to go halal": the confirmed details, the gap check, the fix options and
// the plan settings. Kept in this browser (localStorage), separate from the shared profile store.
// Uploaded files are never stored; only what Gemini read from them.

import { useSyncExternalStore } from "react";
import type { BusinessProfile, ComplianceGap, CostOptimisationResult, FixOption, RoadmapItem } from "@/lib/types";
import type { AssessmentCheckpoint, AssessmentResult } from "./lib/assessment-checkpoint";
import { actionGaps, blankRow, categories, emptyProfile, type Action, type Finding, type Mode, type Profile } from "./lib/domain";
import type { IntakeResult } from "./lib/document-intake";
import { demoActions, demoFindings, demoProfile } from "./lib/demo";
import { optimise } from "./lib/optimiser";

export type Quote = { upfront: number; monthly: number };
export type Quotes = Record<string, Quote>;
export type Plan = ReturnType<typeof optimise>;

export interface CostState {
  sample: boolean; // the Kopi Kita sample café instead of your shop
  draft: Profile | null; // details as confirmed on "Check details"; null = not looked at yet
  intake: IntakeResult | null; // what Gemini read from the last uploads
  result: AssessmentResult;
  checkpoint: AssessmentCheckpoint;
  budget: number | null; // null = use the budget from Your shop
  mode: Mode;
  monthlyCap: number | null;
  choices: Record<string, string>;
  quotes: Quotes;
  done: string[];
}

const KEY = "halal-platform:cost-v1";
const EMPTY_RESULT: AssessmentResult = { findings: [], actions: [], sources: [], notice: "" };
const INITIAL: CostState = {
  sample: false,
  draft: null,
  intake: null,
  result: EMPTY_RESULT,
  checkpoint: {},
  budget: null,
  mode: "cost",
  monthlyCap: null,
  choices: {},
  quotes: {},
  done: [],
};

let state: CostState = INITIAL;
let loaded = false;
const listeners = new Set<() => void>();

function load() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) state = { ...INITIAL, ...JSON.parse(raw), checkpoint: {} };
  } catch {
    /* start fresh */
  }
}

export function setCost(patch: Partial<CostState> | ((s: CostState) => Partial<CostState>)) {
  load();
  state = { ...state, ...(typeof patch === "function" ? patch(state) : patch) };
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...state, checkpoint: {} }));
  } catch {
    /* still works in memory */
  }
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useCost(): CostState {
  return useSyncExternalStore(
    subscribe,
    () => (load(), state),
    () => INITIAL,
  );
}

/** Start again with your own shop (clears the sample and any results). */
export function resetCost() {
  setCost({ ...INITIAL });
}

export function loadSampleCafe() {
  setCost({ ...INITIAL, sample: true, draft: demoProfile, result: { ...EMPTY_RESULT, findings: demoFindings, actions: demoActions }, budget: demoProfile.budget });
}

// ---------- From "Your shop" to the details the gap check needs ----------

const TYPE_LABEL: Record<BusinessProfile["type"], string> = {
  restaurant: "Restaurant",
  cafe: "Café",
  "food-stall": "Food stall",
  bakery: "Bakery",
  catering: "Catering",
  other: "Food business",
};

export function profileFromShop(p: BusinessProfile): Profile {
  const muslim = p.employees.filter((e) => e.isMuslim).length;
  const trained = p.employees.filter((e) => e.hasHalalTraining).length;
  const notes = [
    p.servesPork ? "Menu currently includes pork dishes." : p.servesPork === false ? "No pork on the menu." : "",
    p.servesAlcohol ? "Serves alcohol." : "",
    p.openingHours ? `Opening hours: ${p.openingHours}.` : "",
    p.seats ? `About ${p.seats} seats.` : "",
    p.notes,
  ].filter(Boolean);
  return {
    ...emptyProfile,
    name: p.name,
    type: [TYPE_LABEL[p.type], p.cuisine && p.cuisine !== TYPE_LABEL[p.type] ? `(${p.cuisine})` : ""].filter(Boolean).join(" "),
    location: p.district,
    state: p.state,
    outlets: 1,
    employees: p.employees.length || null,
    budget: p.availableBudgetRM,
    muslimCount: p.employees.length ? String(muslim) : "",
    halalTraining: p.employees.length ? `${trained} of ${p.employees.length} staff have halal training` : "",
    certificate: "No",
    schemes: ["food_premises"],
    ingredients: p.menuItems.map((m) => ({ ...blankRow, menu: m, evidence: "Your shop menu" })),
    observations: notes.join(" "),
    confirmed: false,
  };
}

/** Details from Your shop, with anything Gemini read from the papers filled in on top. */
export function mergeIntake(base: Profile, intake: IntakeResult): Profile {
  const read = intake.profile;
  const out: Profile = { ...base, evidenceReferences: read.evidenceReferences, fictional: read.fictional };
  for (const [k, v] of Object.entries(read) as [keyof Profile, unknown][]) {
    if (k === "ingredients" || k === "schemes" || k === "confirmed" || k === "budget") continue;
    if (v !== "" && v !== null && v !== undefined) (out as Record<string, unknown>)[k] = v;
  }
  if (read.ingredients.length) out.ingredients = [...read.ingredients, ...base.ingredients.filter((r) => !read.ingredients.some((x) => x.menu === r.menu))];
  if (read.schemes?.length) out.schemes = read.schemes;
  out.confirmed = false;
  return out;
}

// ---------- Plan ----------

export function withQuotes(actions: Action[], quotes: Quotes): Action[] {
  return actions.map((a) => (quotes[a.id] ? { ...a, ...quotes[a.id], costSource: "Your quote" } : a));
}

export function planFor(s: CostState, budget: number): Plan | null {
  if (!s.result.findings.length) return null;
  return optimise(s.result.findings, withQuotes(s.result.actions, s.quotes), budget, s.mode, s.choices, s.monthlyCap);
}

export function budgetFor(s: CostState, shop: BusinessProfile): number {
  return s.budget ?? s.draft?.budget ?? shop.availableBudgetRM ?? 3000;
}

// ---------- What "Is it worth it?" reads ----------

const AREA: Record<Finding["category"], ComplianceGap["area"]> = {
  "Business registration": "documentation",
  "Ingredients and suppliers": "ingredients",
  "Menu and food preparation": "kitchen",
  Staffing: "staff",
  "Employee training": "staff",
  "Kitchen and premises": "premises",
  Documentation: "documentation",
  "Internal halal controls": "documentation",
  "Operational procedures": "kitchen",
};
void categories;

export function toViability(findings: Finding[], actions: Action[], plan: Plan): CostOptimisationResult {
  const gaps: ComplianceGap[] = findings.map((f) => ({
    id: f.id,
    requirement: f.title,
    area: AREA[f.category],
    status: f.status === "satisfied" || f.status === "na" ? "met" : f.status === "action" ? "missing" : "partial",
    evidence: f.situation,
  }));
  const options: FixOption[] = actions
    .filter((a) => a.upfront !== null)
    .map((a) => ({ id: a.id, gapId: a.gapId, description: a.title, costRM: a.upfront ?? 0, timeWeeks: Math.ceil(a.days / 7) }));
  const chosen = plan.plan.actions;
  const roadmap: RoadmapItem[] = chosen
    .map((a) => ({ a, at: plan.plan.schedule[a.id] }))
    .sort((x, y) => (x.at?.start ?? 0) - (y.at?.start ?? 0))
    .map(({ a, at }, i) => ({ order: i + 1, action: a.title, costRM: a.upfront, dueWeek: Math.ceil((at?.end ?? a.days) / 7), done: false }));
  // The plan that covers every required fix, even if it is over budget: that is the real cost of going halal.
  const target = plan.target ?? plan.plan;
  return {
    gaps,
    options,
    chosenOptionIds: chosen.map((a) => a.id),
    roadmap,
    totalSwitchingCostRM: target.upfront,
    totalTimeWeeks: Math.max(1, Math.ceil(target.days / 7)),
    isStub: false,
    updatedAt: new Date().toISOString(),
  };
}

export { actionGaps };
