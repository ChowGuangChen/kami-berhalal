// Phase 3 main estimate: learn from the places around you. OWNER: chow.
// Google review counts stand in for how busy a place is. If halal places that sell your kind of food
// get more reviews than non-halal ones nearby, going halal should move you toward their level.
// Then subtract the non-Muslim regulars who leave because the food tastes different.
// (Sales lost from dropping pork and alcohol dishes are handled on the verdict page, not here.)

import type { BusinessProfile, Range, UpliftEstimate } from "@/lib/types";
import type { BusinessFacts } from "./business";
import { CUISINE_GROUP_LABELS, cuisineGroupOf, SLOTS, type AreaScan, type CuisineGroup, type Place } from "./places";

const r = (low: number, likely: number, high: number): Range => ({ low, likely, high });

/** Guess the shop's kind of food from its menu. The owner can change it on the page. */
export function guessShopCuisine(profile: BusinessProfile): CuisineGroup {
  if (profile.type === "cafe" || profile.type === "bakery") return "cafe";
  const g = cuisineGroupOf("", profile.menuItems.join(" "), "");
  return g === "fast-food" ? "western" : g;
}

// Assumption: share of non-Muslim customers who stop coming in year one because recipes change
// (no lard, no Chinese cooking wine, certified sauces). Highest where those flavours define the food.
export const TASTE_LOSS: Record<CuisineGroup, Range> = {
  chinese: r(0.05, 0.12, 0.2),
  western: r(0.02, 0.05, 0.1),
  "japanese-korean": r(0.03, 0.08, 0.15),
  cafe: r(0.01, 0.03, 0.05),
  malay: r(0, 0.01, 0.02),
  indian: r(0, 0.02, 0.04),
  "fast-food": r(0, 0.02, 0.04),
  other: r(0.02, 0.05, 0.1),
};

// ---------- Price match ----------
// Google Malaysia price levels, roughly per person: $ up to RM 20, $$ RM 20–40, $$$ RM 40–80, $$$$ above.
export function priceLevelOf(bill: number | null): number | null {
  if (!bill) return null;
  return bill < 20 ? 1 : bill < 40 ? 2 : bill < 80 ? 3 : 4;
}
const LEVEL: Record<string, number> = { Free: 0, $: 1, $$: 2, $$$: 3, $$$$: 4 };
export const priceLabel = (l: number | null) => (l == null ? "unknown" : "$".repeat(Math.max(1, l)));

// ---------- Lunch vs dinner ----------
export interface SlotDemand {
  id: string;
  label: string;
  halal: number; // share of halal demand in this slot (busy-weighted shops open), sums to 1
  nonHalal: number;
  halalOpen: number; // halal shops open in this slot
  you: boolean | null;
}

export interface Timing {
  slots: SlotDemand[];
  parsed: boolean; // your opening hours were understood
  placesWithHours: number;
  coverage: number | null; // share of halal demand falling in slots you are open
  peerCoverage: number | null; // the same for a typical halal shop nearby
  factor: number; // multiplies the gain
  crowd: { what: string; when: string; count: number }[];
  note: string;
}

const CROWD_TIMES: Record<string, string> = {
  office: "weekday lunch",
  campus: "lunch and evening",
  school: "breakfast and after-school tea",
  mosque: "Friday lunch and after evening prayers",
  mall: "lunch, dinner and weekends",
  station: "breakfast and after-work dinner",
  hospital: "all day, visitors and staff",
};

function spans(hours: string): [number, number][] {
  const out: [number, number][] = [];
  const re = /(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm)?\s*[–\-to]+\s*(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm)?/gi;
  for (const m of hours.matchAll(re)) {
    const h = (x: string, mm: string | undefined, ap: string | undefined) => {
      let v = +x % 24;
      if (ap?.toLowerCase() === "pm" && v < 12) v += 12;
      if (ap?.toLowerCase() === "am" && v === 12) v = 0;
      return v + (mm ? +mm / 60 : 0);
    };
    const a = h(m[1], m[2], m[3]);
    let b = h(m[4], m[5], m[6]);
    if (b <= a) b += 24; // past midnight
    out.push([a, b]);
  }
  return out;
}

/**
 * When do people eat here? Each nearby shop "votes" for the meal slots it is open, weighted by how busy it is
 * (Google reviews, capped so one giant does not dominate). Shops open when customers come, so this is a
 * stand-in for the area's demand by time of day. Then: how much of that halal demand falls in your hours,
 * compared with a typical halal shop nearby?
 */
export function timingFactor(openingHours: string, scan: AreaScan | null, drivers: Record<string, number>): Timing {
  const sp = spans(openingHours || "");
  const parsed = sp.length > 0;
  const youOpen = (from: number, to: number) => sp.some(([a, b]) => {
    const covered = Math.max(0, Math.min(b, to) - Math.max(a, from));
    return covered >= (to - from) / 2;
  });
  const you = SLOTS.map((sl) => (parsed ? youOpen(sl.from, sl.to) : null));

  const withHours = (scan?.places ?? []).filter((p) => p.slots);
  const w = (p: Place) => Math.min(3000, p.reviews ?? 0) + 10;
  const curve = (ps: Place[]) => {
    const tot = SLOTS.map((_, i) => ps.reduce((t, p) => t + (p.slots![i] ? w(p) : 0), 0));
    const sum = tot.reduce((a, b) => a + b, 0) || 1;
    return tot.map((x) => x / sum);
  };
  const halalPs = withHours.filter(isHalal);
  const hc = curve(halalPs);
  const nc = curve(withHours.filter((p) => p.halal === "not-halal"));
  const slots: SlotDemand[] = SLOTS.map((sl, i) => ({ id: sl.id, label: sl.label, halal: hc[i], nonHalal: nc[i], halalOpen: halalPs.filter((p) => p.slots![i]).length, you: you[i] }));

  const cover = (open: (i: number) => boolean) => hc.reduce((t, x, i) => t + (open(i) ? x : 0), 0);
  const enough = halalPs.length >= 5;
  const coverage = enough && parsed ? cover((i) => !!you[i]) : null;
  const peerCovers = halalPs.map((p) => cover((i) => p.slots![i])).sort((a, b) => a - b);
  const peerCoverage = enough ? peerCovers[Math.floor(peerCovers.length / 2)] : null;
  const factor = coverage != null && peerCoverage ? Math.min(1.1, Math.max(0.2, coverage / peerCoverage)) : 1;

  const crowd = Object.entries(CROWD_TIMES).filter(([k]) => (drivers[k] ?? 0) > 0).map(([k, when]) => ({ what: k, when, count: drivers[k] }));
  crowd.push({ what: "residents", when: "dinner and weekends", count: 0 });

  const pc = (x: number) => `${Math.round(x * 100)}%`;
  const peak = slots.reduce((a, b) => (b.halal > a.halal ? b : a), slots[0]);
  const note = !enough
    ? "Too few halal shops with opening hours to read the time of day, so no adjustment"
    : !parsed
    ? `Halal demand here peaks at ${peak.label.toLowerCase()}. Your opening hours aren't in the profile, so no adjustment`
    : `Your hours catch ${pc(coverage!)} of halal demand here, a typical halal shop catches ${pc(peerCoverage!)}. Peak: ${peak.label.toLowerCase()} (${pc(peak.halal)})`;
  return { slots, parsed, placesWithHours: withHours.length, coverage, peerCoverage, factor, crowd, note };
}

// Assumption: share of the gap to a typical halal peer you close in the first year.
export const RAMP = r(0.3, 0.5, 0.7);
const MIN_REVIEWS = 10; // ignore brand-new or barely reviewed listings
const MAX_GAIN = 0.6; // Assumption: a small shop can't take on more than 60% more customers in a year (seats, staff).

export interface PeerSide {
  n: number;
  median: number;
  places: Place[];
}

export interface GroupRatio {
  group: CuisineGroup;
  halal: PeerSide;
  nonHalal: PeerSide;
  ratio: number;
  weight: number;
}

export interface PeerComparison {
  basis: "same-food" | "all-food";
  /** Your own kind of food nearby, at any price: how many halal and non-halal places Google lists. */
  own: { halal: number; nonHalal: number; gap: boolean };
  priceLevel: number | null; // the shop's own
  priceMatched: "same" | "near" | "any";
  group: CuisineGroup;
  halal: PeerSide; // all halal peers used (for display)
  nonHalal: PeerSide;
  groups: GroupRatio[]; // like-for-like comparisons, one per kind of food
  rawRatio: number; // weighted average of the per-food ratios
  evidence: number; // 0..1, how much we trust it (more peers, own food type → higher)
  ratio: number; // rawRatio pulled toward 1 by weak evidence, then capped
}

function median(xs: number[]) {
  if (!xs.length) return 0;
  const a = [...xs].sort((x, y) => x - y);
  const m = Math.floor(a.length / 2);
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
}

function side(ps: Place[]): PeerSide {
  const s = ps.filter((p) => (p.reviews ?? 0) >= MIN_REVIEWS).sort((a, b) => (b.reviews ?? 0) - (a.reviews ?? 0));
  return { n: s.length, median: median(s.map((p) => p.reviews ?? 0)), places: s };
}

const isHalal = (p: Place) => p.halal === "halal" || p.halal === "likely";
// Big chains have huge review counts that say little about a single shop, so they are left out.
const isChain = (p: Place) => /JAKIM-certified chain/.test(p.halalReason) || p.group === "fast-food";

// Compare halal vs non-halal within each kind of food (so busy Malay stalls are not compared with quiet
// Chinese ones), then average the ratios, giving your own kind of food double weight.
// Weak evidence is pulled toward ×1 (no difference): evidence = weight ÷ (weight + 8).
/** Your own kind of food nearby, at any price: how many halal and non-halal places are listed. */
export function ownFood(scan: AreaScan, group: CuisineGroup) {
  const mine = scan.places.filter((p) => p.group === group && !isChain(p));
  const halal = mine.filter(isHalal).length;
  return { halal, nonHalal: mine.filter((p) => p.halal === "not-halal").length, gap: halal < 2 };
}

export function comparePeers(scan: AreaScan, group: CuisineGroup, bill: number | null = null): PeerComparison | null {
  const base = scan.places.filter((p) => p.reviews != null && !isChain(p));
  if (!base.length) return null;
  const own = ownFood(scan, group);
  const level = priceLevelOf(bill);
  const lv = (p: Place) => (p.price ? LEVEL[p.price] ?? null : null);

  const build = (pool: Place[]) => {
    const groups: GroupRatio[] = [];
    for (const g of new Set(pool.map((p) => p.group ?? "other"))) {
      const ps = pool.filter((p) => (p.group ?? "other") === g);
      const h = side(ps.filter(isHalal));
      const n = side(ps.filter((p) => p.halal === "not-halal"));
      if (h.n < 2 || n.n < 2 || !n.median) continue;
      groups.push({ group: g, halal: h, nonHalal: n, ratio: h.median / n.median, weight: Math.min(h.n, n.n) * (g === group ? 2 : 1) });
    }
    return groups;
  };
  // Prefer places at your price (or unknown price); widen to one level either side, then any price, if too few.
  let groups: GroupRatio[] = [];
  let priceMatched: PeerComparison["priceMatched"] = "any";
  if (level != null) {
    groups = build(base.filter((p) => lv(p) == null || lv(p) === level));
    priceMatched = "same";
    if (groups.reduce((t, g) => t + g.weight, 0) < 4) {
      groups = build(base.filter((p) => lv(p) == null || Math.abs((lv(p) as number) - level) <= 1));
      priceMatched = "near";
    }
  }
  if (!groups.length) { groups = build(base); priceMatched = "any"; }
  if (!groups.length) return null;

  const W = groups.reduce((t, g) => t + g.weight, 0);
  const logR = groups.reduce((t, g) => t + g.weight * Math.log(g.ratio), 0) / W;
  // When your own food has no halal peers, other foods are weaker evidence: halve their weight in the trust score.
  const evidence = (groups.some((g) => g.group === group) ? W : W / 2) / ((groups.some((g) => g.group === group) ? W : W / 2) + 8);
  const ratio = Math.min(2, Math.max(0.5, Math.exp(evidence * logR)));
  const all = (k: "halal" | "nonHalal"): PeerSide => {
    const places = groups.flatMap((g) => g[k].places).sort((a, b) => (b.reviews ?? 0) - (a.reviews ?? 0));
    return { n: places.length, median: median(places.map((p) => p.reviews ?? 0)), places };
  };
  return { basis: groups.some((g) => g.group === group) ? "same-food" : "all-food", own, priceLevel: level, priceMatched, group, halal: all("halal"), nonHalal: all("nonHalal"), groups, rawRatio: Math.exp(logR), evidence, ratio };
}

export function estimateFromPeers(facts: BusinessFacts, cmp: PeerComparison, group: CuisineGroup, base: UpliftEstimate, timing: Timing): UpliftEstimate {
  const T = facts.monthlyCustomers ?? 0;
  const bill = facts.avgSpendRM ?? 0;
  const m0 = facts.muslimCustomerShareNow ?? 0.1;
  const nonMuslim = T * (1 - m0);
  // Extra customers a month if you became as busy as a typical halal peer. If halal places here are not busier,
  // there is no evidence of a gain (it does not mean you would lose customers by certifying; losses are counted separately).
  const potential = Math.min(T * MAX_GAIN, Math.max(0, T * (cmp.ratio - 1)));
  const tf = timing.factor;
  const gain = r(potential * RAMP.low * tf, potential * RAMP.likely * tf, potential * RAMP.high * tf);
  const tl = TASTE_LOSS[group];
  const taste = r(nonMuslim * tl.low, nonMuslim * tl.likely, nonMuslim * tl.high);
  const customers = r(gain.low - taste.high, gain.likely - taste.likely, gain.high - taste.low);
  const revenue = r(customers.low * bill, customers.likely * bill, customers.high * bill);
  const n = (x: number) => Math.round(x).toLocaleString("en-MY");
  const rn = (x: Range) => `${n(x.low)} to ${n(x.high)} (likely ${n(x.likely)})`;
  const label = CUISINE_GROUP_LABELS[group].toLowerCase();
  const steps: NonNullable<UpliftEstimate["steps"]> = [
    { label: "Your customers a month today", value: n(T), note: `${Math.round(m0 * 100)}% Muslim, ${n(nonMuslim)} non-Muslim` },
    { label: "Price match", value: priceLabel(cmp.priceLevel), note: cmp.priceMatched === "same" ? "Compared only with places at your price level (or with no price listed)" : cmp.priceMatched === "near" ? "Too few at your exact price, so places one level either side were included" : "Price not used: too few places or no average bill" },
    { label: "Places compared", value: `${cmp.halal.n} halal, ${cmp.nonHalal.n} not`, note: `Compared like for like within ${cmp.groups.length} kind${cmp.groups.length > 1 ? "s" : ""} of food: ${cmp.groups.map((g) => `${CUISINE_GROUP_LABELS[g.group]} ×${g.ratio.toFixed(2)}`).join(", ")}${cmp.own.gap ? `. Gap: only ${cmp.own.halal} halal ${label} place${cmp.own.halal === 1 ? "" : "s"} nearby, so this borrows from other kinds of food` : ""}` },
    { label: "Halal vs non-halal, average", value: `×${cmp.rawRatio.toFixed(2)}`, note: `By median Google reviews; your kind of food counts double` },
    { label: "After allowing for thin evidence", value: `×${cmp.ratio.toFixed(2)}`, note: `Evidence strength ${Math.round(cmp.evidence * 100)}%: fewer places pull the figure toward ×1 (no difference); capped between ×0.5 and ×2` },
    { label: "Customers a month at a typical halal peer's level", value: `+${n(potential)}`, note: cmp.ratio < 1 ? "Halal places here are not busier, so no gain is assumed" : `Your customers today × (ratio − 1), at most +${MAX_GAIN * 100}% (seats and staff)` },
    { label: "Year one: share of that you reach", value: `${RAMP.low * 100}–${RAMP.high * 100}%`, note: "Assumption: new customers take time to find you" },
    { label: "Time of day", value: `×${tf.toFixed(2)}`, note: timing.note },
    { label: "New customers from going halal", value: rn(gain) },
    { label: "Non-Muslim regulars lost to taste change", value: `−${rn(taste)}`, note: `${Math.round(tl.low * 100)}–${Math.round(tl.high * 100)}% of non-Muslim customers for ${label} food (assumption)` },
    { label: "Net extra customers a month", value: rn(customers) },
    { label: "Net extra sales a month", value: `RM ${n(revenue.low)} to ${n(revenue.high)}`, note: `At your average bill of RM ${bill.toFixed(2)}. Lost pork and alcohol dish sales are counted on the verdict page.` },
  ];
  return {
    ...base,
    extraMonthlyCustomers: Math.round(customers.likely),
    extraMonthlyRevenueRM: revenue.likely,
    extraCustomersRange: customers,
    extraRevenueRange: revenue,
    confidence: cmp.basis === "same-food" && cmp.evidence >= 0.6 ? "medium" : "low",
    steps,
    method: "peers",
    peerRatio: cmp.ratio,
    tasteLossRange: taste,
    cuisineGroup: group,
    avgBillRM: bill,
  };
}
