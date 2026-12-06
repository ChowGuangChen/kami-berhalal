// Phase 3: extra customers and sales after certification, from who lives nearby and how many halal
// options they already have. OWNER: chow. Every step is returned in `steps` so the page can show the working.

import type { Range, UpliftEstimate } from "@/lib/types";
import type { BusinessFacts } from "./business";
import { DISTRICTS } from "./data/districts";
import { BUKIT_JALIL_OSM, SEATS, STATE_MUSLIM_PCT } from "./data/areas";

const r = (low: number, likely: number, high: number): Range => ({ low, likely, high });

// ---------- Muslim share of an area ----------

// Malays are Muslim by the Federal Constitution's definition. For the other groups we use fixed shares for
// Chinese and Indian Malaysians (about 1% and 4% Muslim) and "other citizens" (30%), then solve for the
// share among other bumiputera and non-citizens so that each state's total matches its Census 2020 figure.
const W = { malay: 1, chinese: 0.01, indian: 0.04, otherCitizen: 0.3 };

const stateK: Record<string, number> = {};
for (const state of Object.keys(STATE_MUSLIM_PCT)) {
  const rows = DISTRICTS.filter((d) => d[0] === state);
  const sum = (i: number) => rows.reduce((a, d) => a + (d[i] as number), 0);
  const total = sum(2);
  const fixed = sum(3) * W.malay + sum(5) * W.chinese + sum(6) * W.indian + sum(7) * W.otherCitizen;
  const flexible = sum(4) + sum(8);
  const k = flexible > 0 ? (total * (STATE_MUSLIM_PCT[state] / 100) - fixed) / flexible : 0;
  stateK[state] = Math.min(1, Math.max(0, k));
}

export interface Area {
  id: string;
  label: string;
  kind: "seat" | "district";
  state: string;
  population: number;
  muslimShare: number; // 0..1
  basis: string;
}

function districtArea(d: (typeof DISTRICTS)[number]): Area {
  const [state, district, total, malay, bumiOther, chinese, indian, otherCit, nonCit] = d;
  const k = stateK[state] ?? 0.5;
  const muslim = malay + chinese * W.chinese + indian * W.indian + otherCit * W.otherCitizen + (bumiOther + nonCit) * k;
  return {
    id: `district:${state}|${district}`,
    label: district === state ? state : `${district}, ${state}`,
    kind: "district",
    state,
    population: Math.round(total * 1000),
    muslimShare: muslim / total,
    basis: `District ethnic mix (DOSM 2026 estimate): ${pct(malay / total)} Malay, ${pct(bumiOther / total)} other bumiputera, ${pct(chinese / total)} Chinese, ${pct(indian / total)} Indian, ${pct(nonCit / total)} non-citizens.`,
  };
}

function seatArea(s: (typeof SEATS)[number]): Area {
  const [state, seat, population, bumi, chinese, indian, other, nonCitPct] = s;
  const rows = DISTRICTS.filter((d) => d[0] === state);
  const malay = rows.reduce((a, d) => a + d[3], 0);
  const bumiOther = rows.reduce((a, d) => a + d[4], 0);
  const k = stateK[state] ?? 0.5;
  const bumiMuslim = (malay + bumiOther * k) / (malay + bumiOther);
  const citizenMuslim = (bumi * bumiMuslim + chinese * W.chinese + indian * W.indian + other * W.otherCitizen) / 100;
  const nc = nonCitPct / 100;
  return {
    id: `seat:${seat}`,
    label: `${seat.slice(6)} (${seat.slice(0, 5)}), ${state}`,
    kind: "seat",
    state,
    population,
    muslimShare: (1 - nc) * citizenMuslim + nc * k,
    basis: `Parliamentary seat (DOSM Kawasanku): citizens are ${bumi}% bumiputera, ${chinese}% Chinese, ${indian}% Indian; ${nonCitPct}% of residents are non-citizens.`,
  };
}

export const AREAS: Area[] = [...SEATS.map(seatArea), ...DISTRICTS.map(districtArea)];
export const BUKIT_JALIL_ID = "seat:P.122 Seputeh";

export const PRESETS = [
  { id: BUKIT_JALIL_ID, label: "Bukit Jalil, near APU (Seputeh seat)" },
  { id: "seat:P.103 Puchong", label: "Puchong (next to Bukit Jalil)" },
  { id: "seat:P.105 Petaling Jaya", label: "Petaling Jaya" },
  { id: "district:W.P. Kuala Lumpur|W.P. Kuala Lumpur", label: "Kuala Lumpur (whole city)" },
];

/** Best area for the profile: a matching seat or district name, else the state's first district. */
export function guessArea(district: string, state: string): string {
  const d = district.trim().toLowerCase();
  if (d) {
    if (/bukit jalil|technology park|apu|sri petaling|seputeh/.test(d)) return BUKIT_JALIL_ID;
    const seat = SEATS.find((s) => s[1].toLowerCase().includes(d));
    if (seat) return `seat:${seat[1]}`;
    const dist = DISTRICTS.find((x) => x[1].toLowerCase() === d || (d.length > 3 && x[1].toLowerCase().includes(d)));
    if (dist) return `district:${dist[0]}|${dist[1]}`;
  }
  const first = DISTRICTS.find((x) => x[0] === state);
  return first ? `district:${first[0]}|${first[1]}` : BUKIT_JALIL_ID;
}

export function getArea(id: string): Area | undefined {
  return AREAS.find((a) => a.id === id);
}

// ---------- Competition ----------

export interface CompetitionInput {
  halalPlacesNearby: number | null; // within about 1.5 km
  allPlacesNearby: number | null;
}

/** Known snapshot for the area, if we have one. */
export function competitionSnapshot(areaId: string) {
  return areaId === BUKIT_JALIL_ID ? BUKIT_JALIL_OSM : null;
}

// ---------- Uplift ----------

export interface UpliftAssumptions {
  captureLow: number;
  captureLikely: number;
  captureHigh: number; // share of the gap to "fair share" of Muslim customers won in year one
  mixedGroupLow: number;
  mixedGroupLikely: number;
  mixedGroupHigh: number; // extra non-Muslim visits per Muslim share of the area, from groups that now can eat together
}

export const DEFAULT_ASSUMPTIONS: UpliftAssumptions = {
  captureLow: 0.15,
  captureLikely: 0.3,
  captureHigh: 0.5,
  mixedGroupLow: 0.05,
  mixedGroupLikely: 0.12,
  mixedGroupHigh: 0.2,
};

export function estimateUpliftFromLocation(
  facts: BusinessFacts,
  area: Area,
  comp: CompetitionInput,
  muslimShareOverride: number | null,
  a: UpliftAssumptions = DEFAULT_ASSUMPTIONS,
): UpliftEstimate {
  const M = Math.min(0.98, Math.max(0, muslimShareOverride ?? area.muslimShare));
  const C = facts.monthlyCustomers ?? 0;
  const bill = facts.avgSpendRM ?? 0;
  const m0 = facts.muslimCustomerShareNow ?? Math.min(M, 0.1);
  const nonMuslimNow = C * (1 - m0);
  const muslimNow = C * m0;

  // If Muslims came at the same rate as the non-Muslims who already come, how many would there be?
  const fairShare = M < 1 ? nonMuslimNow * (M / (1 - M)) : 0;
  const gap = Math.max(0, fairShare - muslimNow);

  const h =
    comp.halalPlacesNearby != null && comp.allPlacesNearby
      ? Math.min(1, comp.halalPlacesNearby / comp.allPlacesNearby)
      : M; // with no count, assume the food scene mirrors the population
  // Assumption: where most food places are already halal, a newly certified one wins less (×0.6 when all are);
  // where halal options are scarce, it wins more (×1.2 when none are).
  const competition = 1.2 - 0.6 * h;

  const newMuslim = r(gap * a.captureLow * competition, gap * a.captureLikely * competition, gap * a.captureHigh * competition);
  const mixed = r(nonMuslimNow * M * a.mixedGroupLow, nonMuslimNow * M * a.mixedGroupLikely, nonMuslimNow * M * a.mixedGroupHigh);
  const customers = r(newMuslim.low + mixed.low, newMuslim.likely + mixed.likely, newMuslim.high + mixed.high);
  const revenue = r(customers.low * bill, customers.likely * bill, customers.high * bill);

  const haveCounts = comp.halalPlacesNearby != null && comp.allPlacesNearby != null;
  const steps: UpliftEstimate["steps"] = [
    { label: "Muslim share of the area", value: pct(M), note: muslimShareOverride != null ? "Your figure" : area.basis },
    { label: "Customers a month today", value: num(C), note: `${pct(m0)} Muslim (${num(muslimNow)}), ${num(nonMuslimNow)} non-Muslim` },
    { label: "Muslim customers at a fair share", value: num(fairShare), note: "If Muslims nearby came as often as non-Muslims nearby already do" },
    { label: "Gap to fair share", value: num(gap) },
    { label: "Halal share of nearby food places", value: pct(h), note: haveCounts ? `${comp.halalPlacesNearby} of ${comp.allPlacesNearby} places` : "No count given: assumed to match the population" },
    { label: "Competition factor", value: `×${competition.toFixed(2)}`, note: "1.2 when nobody nearby is halal, 0.6 when everybody is" },
    { label: "New Muslim customers", value: rangeNum(newMuslim), note: `Year one wins ${pct(a.captureLow)}–${pct(a.captureHigh)} of the gap (assumption; the survey tests this)` },
    { label: "Mixed groups that can now come", value: rangeNum(mixed), note: "Non-Muslim regulars who bring Muslim friends or colleagues (assumption)" },
    { label: "Extra customers a month", value: rangeNum(customers) },
    { label: "Extra sales a month", value: `RM ${num(revenue.low)} – ${num(revenue.high)}`, note: `At your average bill of RM ${bill.toFixed(2)}` },
  ];

  return {
    muslimPopulationShare: M,
    nearbyHalalCompetitors: comp.halalPlacesNearby ?? 0,
    extraMonthlyCustomers: Math.round(customers.likely),
    extraMonthlyRevenueRM: revenue.likely,
    confidence: facts.muslimCustomerShareNow != null && haveCounts ? "medium" : "low",
    areaLabel: area.label,
    halalShareNearby: h,
    extraCustomersRange: customers,
    extraRevenueRange: revenue,
    steps,
    source: "location",
    gapCustomers: gap,
    competitionFactor: competition,
    captureUsed: r(a.captureLow, a.captureLikely, a.captureHigh),
    mixedRange: mixed,
    avgBillRM: bill,
  };
}

function pct(x: number) {
  return `${Math.round(x * 100)}%`;
}
function num(x: number) {
  return Math.round(x).toLocaleString("en-MY");
}
function rangeNum(x: Range) {
  return `${num(x.low)} – ${num(x.high)} (likely ${num(x.likely)})`;
}
