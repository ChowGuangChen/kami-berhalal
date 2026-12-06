// Phase 3 AI analysis with Gemini. OWNER: chow.
// 1. classifyPlaces(): Gemini decides halal status for places the rules could not.
// 2. analyseUplift(): Gemini reviews every factor (keeps, adds or drops each one) and estimates the uplift,
//    using only the data we pass: DOSM census figures, the OpenStreetMap scan, the owner's numbers and the formula result.
// Both fall back to rule-based answers when there is no key or the quota runs out.

import { askAI } from "@/lib/ai";
import type { BusinessProfile, UpliftEstimate } from "@/lib/types";
import type { BusinessFacts } from "./business";
import { DRIVER_LABELS, summarise, type AreaScan, type HalalStatus } from "./places";
import type { Area } from "./uplift";
import type { PeerComparison, Timing } from "./demand";

// ---------- 1. Classify places ----------

const CLASSIFY_SCHEMA = {
  type: "OBJECT",
  properties: {
    items: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          id: { type: "STRING" },
          halal: { type: "STRING", enum: ["halal", "likely", "not-halal", "unknown"] },
          reason: { type: "STRING" },
        },
        required: ["id", "halal", "reason"],
      },
    },
  },
  required: ["items"],
};

export async function classifyPlaces(scan: AreaScan): Promise<{ scan: AreaScan; byAI: number; isMock: boolean; error?: string }> {
  const todo = scan.places.filter((p) => p.halal === "unknown" || p.halal === "likely").slice(0, 80);
  if (todo.length === 0) return { scan, byAI: 0, isMock: false };
  const res = await askAI({
    task: "classify-halal-status",
    instructions:
      "For each Malaysian food place, judge from its name, cuisine and type whether it is JAKIM halal-certified (halal), probably halal or Muslim-run (likely), clearly not halal (not-halal), or you cannot tell (unknown). Use what you know about Malaysian brands and naming. Reason in under 12 words.",
    input: todo.map((p) => ({ id: p.id, name: p.name, cuisine: p.cuisine, type: p.kind, servesAlcohol: p.alcohol ?? "unknown" })),
    schema: CLASSIFY_SCHEMA,
  });
  const items = (res.data as { items?: { id: string; halal: HalalStatus; reason: string }[] } | undefined)?.items;
  if (res.isMock || !items) return { scan, byAI: 0, isMock: true, error: res.error };
  const map = new Map(items.map((i) => [i.id, i]));
  let byAI = 0;
  const places = scan.places.map((p) => {
    const g = map.get(p.id);
    if (!g || g.halal === p.halal) return g ? { ...p, halalReason: `Gemini: ${g.reason}` } : p;
    byAI++;
    return { ...p, halal: g.halal, halalReason: `Gemini: ${g.reason}` };
  });
  return { scan: { ...scan, places }, byAI, isMock: false };
}

// ---------- 2. Factor review and estimate ----------

export interface Factor {
  name: string;
  status: "kept" | "added" | "removed";
  data: string;
  effect: "raises" | "lowers" | "neutral";
  strength: "high" | "medium" | "low";
  reason: string;
}

export interface Analysis {
  summary: string;
  factors: Factor[];
  estimate: {
    extraCustomersLow: number;
    extraCustomersLikely: number;
    extraCustomersHigh: number;
    extraRevenueLow: number;
    extraRevenueLikely: number;
    extraRevenueHigh: number;
    confidence: "low" | "medium" | "high";
  };
  reasoning: string[];
  assumptions: string[];
  opportunities: string[];
  risks: string[];
  cuisineGap: string;
  dataToCollect: string[];
  by: "gemini" | "rules";
  model?: string;
  error?: string;
}

const STR = { type: "STRING" };
const STRS = { type: "ARRAY", items: STR };
const NUM = { type: "NUMBER" };
const ANALYSIS_SCHEMA = {
  type: "OBJECT",
  properties: {
    summary: STR,
    factors: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          name: STR,
          status: { type: "STRING", enum: ["kept", "added", "removed"] },
          data: STR,
          effect: { type: "STRING", enum: ["raises", "lowers", "neutral"] },
          strength: { type: "STRING", enum: ["high", "medium", "low"] },
          reason: STR,
        },
        required: ["name", "status", "data", "effect", "strength", "reason"],
      },
    },
    estimate: {
      type: "OBJECT",
      properties: {
        extraCustomersLow: NUM, extraCustomersLikely: NUM, extraCustomersHigh: NUM,
        extraRevenueLow: NUM, extraRevenueLikely: NUM, extraRevenueHigh: NUM,
        confidence: { type: "STRING", enum: ["low", "medium", "high"] },
      },
      required: ["extraCustomersLow", "extraCustomersLikely", "extraCustomersHigh", "extraRevenueLow", "extraRevenueLikely", "extraRevenueHigh", "confidence"],
    },
    reasoning: STRS,
    assumptions: STRS,
    opportunities: STRS,
    risks: STRS,
    cuisineGap: STR,
    dataToCollect: STRS,
  },
  required: ["summary", "factors", "estimate", "reasoning", "assumptions", "opportunities", "risks", "cuisineGap", "dataToCollect"],
};

export const ORIGINAL_FACTORS = [
  "Location",
  "Number of Muslim and other-religion residents",
  "Number of halal restaurants nearby",
];

export function buildAnalysisInput(profile: BusinessProfile, facts: BusinessFacts, area: Area, scan: AreaScan, formula: UpliftEstimate, peers: PeerComparison | null, peerEst: UpliftEstimate | null, timing: Timing | null = null) {
  const peerRow = (p: PeerComparison["halal"]["places"][number]) => ({ name: p.name, type: p.cuisine, reviews: p.reviews, rating: p.rating, price: p.price, distanceM: p.distanceM });
  const s = summarise(scan);
  const near = (status: HalalStatus[]) => scan.places.filter((p) => status.includes(p.halal)).slice(0, 12).map((p) => ({ name: p.name, cuisine: p.cuisine || "unspecified", distanceM: p.distanceM }));
  return {
    business: {
      name: profile.name, type: profile.type, menu: profile.menuItems.filter(Boolean), openingHours: profile.openingHours, seats: profile.seats,
      monthlyRevenueRM: facts.monthlyRevenueRM, customersPerMonth: facts.monthlyCustomers && Math.round(facts.monthlyCustomers), avgBillRM: facts.avgSpendRM,
      muslimCustomerShareNow: facts.muslimCustomerShareNow, salesFromPorkOrAlcoholRM_countedOnVerdictPage: Math.round(facts.droppedSalesRM),
    },
    area: { name: area.label, residents: area.population, muslimShareEstimate: +area.muslimShare.toFixed(3), basis: area.basis, source: "DOSM 2026 district estimates / Kawasanku; Census 2020 religion by state" },
    scan: {
      radiusM: scan.radiusM, source: scan.source === "google" ? "Google Places, fetched now" : scan.source === "live" ? "OpenStreetMap, fetched now" : "OpenStreetMap snapshot",
      foodPlaces: s.total, halal: s.halal, likelyHalal: s.likely, notHalal: s.notHalal, unknown: s.unknown,
      foodPlacesWithin500m: s.within500, halalWithin500m: s.halalWithin500,
      cuisines: s.cuisines.slice(0, 12),
      demandDrivers: Object.fromEntries(Object.entries(s.drivers).map(([k, v]) => [DRIVER_LABELS[k as keyof typeof DRIVER_LABELS], v])),
      namedDrivers: scan.drivers.filter((d) => d.type !== "office" && d.name).slice(0, 15).map((d) => `${d.name} (${d.type}, ${d.distanceM} m)`),
      nearestHalal: near(["halal", "likely"]),
      nearestNotHalal: near(["not-halal"]),
      note: scan.source === "google" ? "Google returns the most popular places first, so small stalls may be missing." : "OpenStreetMap misses many small stalls; shares are more reliable than counts.",
    },
    peerComparison: peers && {
      what: "Google review counts of halal vs non-halal places nearby, compared within each kind of food (chains and fast food left out). Review count is a stand-in for how busy a place is.",
      basis: peers.basis === "same-food" ? `same kind of food as this shop (${peers.group})` : "all kinds of food (too few places of this shop's kind)",
      halal: { count: peers.halal.n, medianReviews: peers.halal.median, examples: peers.halal.places.slice(0, 8).map(peerRow) },
      nonHalal: { count: peers.nonHalal.n, medianReviews: peers.nonHalal.median, examples: peers.nonHalal.places.slice(0, 8).map(peerRow) },
      byKindOfFood: peers.groups.map((g) => ({ food: g.group, halalPlaces: g.halal.n, halalMedianReviews: g.halal.median, nonHalalPlaces: g.nonHalal.n, nonHalalMedianReviews: g.nonHalal.median, ratio: +g.ratio.toFixed(2), isThisShopsFood: g.group === peers.group })),
      averageRatio: +peers.rawRatio.toFixed(2),
      thisShopsFoodNearby: { halalPlaces: peers.own.halal, nonHalalPlaces: peers.own.nonHalal, gap: peers.own.gap, meaning: peers.own.gap ? "Almost no halal places sell this food nearby: an open market but no local proof of demand. Say so plainly; do not claim strong proven demand." : "Enough halal peers of this food to compare." },
      priceMatching: peers.priceMatched,
      evidenceStrength: +peers.evidence.toFixed(2),
      ratioUsedAfterShrinkingTowardOne: +peers.ratio.toFixed(2),
    },
    timeOfDay: timing && {
      what: "Share of halal and non-halal demand by meal time, from opening hours of nearby shops weighted by review counts. Already applied in peerBaseline as the 'Time of day' factor.",
      slots: timing.slots.map((x) => ({ slot: x.label, halalShare: +x.halal.toFixed(2), nonHalalShare: +x.nonHalal.toFixed(2), halalShopsOpen: x.halalOpen, shopOpen: x.you })),
      shopHours: profile.openingHours, coverage: timing.coverage, typicalHalalShopCoverage: timing.peerCoverage, factorApplied: +timing.factor.toFixed(2),
      crowdSources: timing.crowd,
    },
    peerBaseline: peerEst && { extraCustomersPerMonth: peerEst.extraCustomersRange, extraRevenueRM: peerEst.extraRevenueRange, tasteChangeLossCustomers: peerEst.tasteLossRange, working: peerEst.steps },
    formulaBaseline_crossCheckOnly: {
      extraCustomersPerMonth: formula.extraCustomersRange, extraRevenueRM: formula.extraRevenueRange,
      working: formula.steps,
    },
    ownersOriginalFactors: ORIGINAL_FACTORS,
  };
}

const INSTRUCTIONS = `Estimate the NET extra customers and sales a month this business would get in its first year after JAKIM halal certification.
Main evidence: peerBaseline, built from peerComparison (how busy nearby halal places of the same food are vs non-halal ones, using Google review counts), minus non-Muslim regulars lost because the food tastes different. formulaBaseline_crossCheckOnly is an older census-based formula: use it only as a sanity check. If peerBaseline is missing, start from the formula.
Rules: do NOT subtract the sales of pork or alcohol dishes being dropped, the verdict page already does that. Review counts already reflect daytime crowds near those peers, so do not add a crowd bonus on top unless the shop's own spot clearly differs from its peers. Watch for weak peer evidence: few peers, big outliers, review counts that reflect age or size rather than traffic.
1. Review the owner's original factors (ownersOriginalFactors) and every other factor in the data. For each, say whether to keep it, add it or remove it, what our data shows, whether it raises or lowers the uplift, and how strongly. Include at least: how busy halal peers are vs non-halal, time of day (does the shop open when halal demand peaks), taste change for non-Muslim regulars, daytime crowd, mosques nearby, halal competition for this food, price fit vs peers, delivery reach. Give 8 to 12 factors.
2. Start from peerBaseline and adjust only where you have a reason from the data. Give low / likely / high NET extra customers a month and NET extra sales in RM a month (customers x avg bill); these can be negative. Explain each adjustment in reasoning, with numbers, and name specific peer places.
3. cuisineGap: one or two sentences on halal places selling this kind of food nearby and how busy they are.
4. summary: two plain sentences for the owner.
5. dataToCollect: what the owner should find out to make this more certain.`;

export async function analyseUplift(input: ReturnType<typeof buildAnalysisInput>, offline: () => Analysis): Promise<Analysis> {
  const res = await askAI({ task: "halal-uplift-analysis", instructions: INSTRUCTIONS, input, schema: ANALYSIS_SCHEMA });
  const d = res.data as Omit<Analysis, "by"> | undefined;
  if (res.isMock || !d?.estimate || !Array.isArray(d.factors)) return { ...offline(), error: res.error };
  return { ...d, by: "gemini", model: res.model };
}

/** Rule-based stand-in when Gemini is not available. Same shape, clearly labelled. */
export function offlineAnalysis(profile: BusinessProfile, facts: BusinessFacts, area: Area, scan: AreaScan, formula: UpliftEstimate, peerEst: UpliftEstimate | null = null): Analysis {
  const s = summarise(scan);
  const M = area.muslimShare;
  const hs = s.halalShare ?? M;
  const crowd = s.drivers.campus * 3 + s.drivers.office + s.drivers.mall * 2 + s.drivers.station * 2;
  const crowdFactor = Math.min(1.3, 1 + crowd / 100);
  const main = peerEst ?? formula;
  const fr = main.extraRevenueRange!;
  const fc = main.extraCustomersRange!;
  const k = peerEst ? 1 : crowdFactor; // review counts already include the crowd
  const pct = (x: number) => `${Math.round(x * 100)}%`;
  return {
    summary: `About ${pct(M)} of residents in ${area.label} are Muslim and ${pct(hs)} of the ${s.total} mapped food places nearby already look halal. Certification could bring roughly ${Math.round(fc.likely * k)} extra customers a month, but treat this as a rough guide until a survey confirms it.`,
    factors: [
      { name: "Location", status: "kept", data: area.label, effect: "neutral", strength: "high", reason: "Sets which population and competitors count." },
      { name: "Muslim share of residents", status: "kept", data: pct(M), effect: M > 0.5 ? "raises" : "lowers", strength: "high", reason: "The people who cannot eat here today." },
      { name: "Other religions (separately)", status: "removed", data: "Merged into non-Muslim", effect: "neutral", strength: "low", reason: "Non-Muslims of any religion can eat halal food, so only Muslim vs non-Muslim matters." },
      { name: "Halal restaurants nearby", status: "kept", data: `${s.halal + s.likely} of ${s.total} places (${pct(hs)})`, effect: hs > 0.5 ? "lowers" : "raises", strength: "medium", reason: "More halal choice means you win a smaller share." },
      { name: "Halal options for your cuisine", status: "added", data: s.cuisines.slice(0, 3).map((c) => `${c.cuisine}: ${c.halal}/${c.total} halal`).join("; ") || "not enough data", effect: "raises", strength: "medium", reason: "A halal version of food that is hard to find halal stands out." },
      { name: "Daytime crowd (campuses, offices, malls, stations)", status: "added", data: `${s.drivers.campus} campuses, ${s.drivers.office} offices, ${s.drivers.mall} malls, ${s.drivers.station} stations`, effect: crowd > 5 ? "raises" : "neutral", strength: crowd > 10 ? "high" : "low", reason: "Census counts where people live, not where they eat lunch." },
      { name: "Mosques and surau nearby", status: "added", data: `${s.drivers.mosque}`, effect: s.drivers.mosque > 0 ? "raises" : "neutral", strength: "low", reason: "A sign of Muslim foot traffic, especially Friday lunch." },
      ...(peerEst ? [{ name: "How busy halal places like yours are", status: "added" as const, data: `×${peerEst.peerRatio?.toFixed(2)} vs non-halal (Google reviews)`, effect: (peerEst.peerRatio ?? 1) >= 1 ? "raises" as const : "lowers" as const, strength: "high" as const, reason: "Real local evidence of whether halal places draw more people here." }] : []),
      { name: "Taste change for non-Muslim regulars", status: "added", data: peerEst?.tasteLossRange ? `${Math.round(peerEst.tasteLossRange.likely)} customers a month` : "not estimated", effect: "lowers", strength: "medium", reason: "No lard or cooking wine changes the flavour some regulars come for." },
      { name: "Price fit", status: "added", data: `Average bill RM ${(facts.avgSpendRM ?? 0).toFixed(0)}`, effect: "neutral", strength: "medium", reason: "Students and office workers compare with cheap mamak and food courts." },
    ],
    estimate: {
      extraCustomersLow: Math.round(fc.low * k), extraCustomersLikely: Math.round(fc.likely * k), extraCustomersHigh: Math.round(fc.high * k),
      extraRevenueLow: fr.low * k, extraRevenueLikely: fr.likely * k, extraRevenueHigh: fr.high * k,
      confidence: peerEst?.confidence ?? "low",
    },
    reasoning: peerEst
      ? [`Used the comparison of busy-ness between nearby halal and non-halal places (×${peerEst.peerRatio?.toFixed(2)}).`, `Net of taste-change losses: ${Math.round(fc.likely)} customers a month.`]
      : [`Started from the formula estimate (${Math.round(fc.likely)} customers a month).`, `Raised it ×${k.toFixed(2)} for the daytime crowd from nearby campuses, offices, malls and stations.`],
    assumptions: ["Rule-based fallback: Gemini was not available, so the adjustments are simple rules."],
    opportunities: ["Offer a halal lunch set for nearby offices and campuses.", "List on food-delivery apps with the halal badge."],
    risks: ["Regulars who come for pork dishes may leave.", "Many halal options already exist nearby."],
    cuisineGap: s.cuisines.length ? `Nearby cuisines: ${s.cuisines.slice(0, 4).map((c) => `${c.cuisine} (${c.halal} of ${c.total} halal)`).join(", ")}.` : "Not enough cuisine data on the map.",
    dataToCollect: ["How many current customers are Muslim", "Lunch-time foot traffic", "Prices of the nearest halal competitors"],
    by: "rules",
  };
}

export function upliftFromAnalysis(formula: UpliftEstimate, a: Analysis, areaLabel: string, halalShare: number | null, halalCount: number): UpliftEstimate {
  const e = a.estimate;
  return {
    ...formula,
    areaLabel,
    halalShareNearby: halalShare ?? formula.halalShareNearby,
    nearbyHalalCompetitors: halalCount,
    extraMonthlyCustomers: Math.round(e.extraCustomersLikely),
    extraMonthlyRevenueRM: e.extraRevenueLikely,
    extraCustomersRange: { low: e.extraCustomersLow, likely: e.extraCustomersLikely, high: e.extraCustomersHigh },
    extraRevenueRange: { low: e.extraRevenueLow, likely: e.extraRevenueLikely, high: e.extraRevenueHigh },
    confidence: e.confidence,
    source: a.by === "gemini" ? "gemini" : "location",
  };
}
