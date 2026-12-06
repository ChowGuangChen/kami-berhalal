// Real survey: shared types and questions (used by the phone page, the server and the owner page). OWNER: chow.

export interface Survey {
  id: string;
  shopName: string;
  areaLabel: string;
  lat: number;
  lon: number;
  radiusM: number; // answers from further away are not paid
  rewardRM: number;
  target: number; // answers wanted
  minSeconds: number; // faster than this is flagged
  createdAt: string;
  open: boolean;
}

export type Religion = "muslim" | "not-muslim" | "skip";
export type Nearby = "live" | "work" | "study" | "passing" | "no";
export type Often = "weekly" | "monthly" | "rarely" | "never";
export type Stay = "yes" | "maybe" | "no";

export interface Answers {
  religion: Religion;
  nearby: Nearby;
  often: Often;
  stayIfNoPork?: Stay; // non-Muslims
  intent?: number; // Muslims: 0 very likely … 4 very unlikely
  spendRM?: number; // midpoint of spendBand (older answers: typed)
  check: string; // attention check, must be "sometimes"
  comment: string;
  // Added in the longer survey. Optional so older answers still load.
  age?: string;
  meals?: string[]; // when they eat out around here
  how?: string[]; // dine in, takeaway, delivery
  spendBand?: number; // index into SPEND_BANDS
  party?: string; // who they usually eat with
  halalRule?: string; // Muslims: what they accept today
  eatNow?: string; // Muslims: where they get this kind of food now
  visits?: string; // Muslims who'd come: how often
  draws?: string[]; // Muslims: what would make them try it
  order?: string; // non-Muslims: what they order there
  tasteChange?: string; // non-Muslims: if the taste changed a little
  mixedGroup?: string; // non-Muslims: eat with Muslim friends or colleagues who can't come now
}

// Question options, shared by the phone page, the checks and the owner's summary.
export const AGE_OPTIONS: [string, string][] = [["18-24", "18–24"], ["25-34", "25–34"], ["35-49", "35–49"], ["50+", "50 or over"]];
export const MEAL_OPTIONS: [string, string][] = [["breakfast", "Breakfast"], ["lunch", "Lunch"], ["tea", "Afternoon tea"], ["dinner", "Dinner"], ["supper", "Late supper"]];
export const HOW_OPTIONS: [string, string][] = [["dine-in", "Eat in"], ["takeaway", "Take away"], ["delivery", "Delivery (Grab, Foodpanda)"]];
export const SPEND_BANDS: [string, number][] = [["Under RM 10", 8], ["RM 10–15", 12.5], ["RM 15–25", 20], ["RM 25–40", 32], ["RM 40–80", 55], ["Over RM 80", 100]];
export const PARTY_OPTIONS: [string, string, number][] = [["alone", "Alone", 1], ["two", "With one other person", 2], ["small", "Group of 3–4", 3.5], ["big", "Group of 5 or more", 6]];
export const HALAL_RULE_OPTIONS: [string, string][] = [
  ["certified", "Only places with a JAKIM halal logo"],
  ["muslim-owned", "Muslim-owned places, even without a logo"],
  ["pork-free", "Any place with no pork or alcohol"],
  ["depends", "It depends on the dish or who I'm with"],
];
export const EAT_NOW_OPTIONS: [string, string][] = [
  ["halal-nearby", "At a halal place nearby"],
  ["far", "I travel further for a halal version"],
  ["home", "I make it at home"],
  ["never", "I don't eat this kind of food, there's no halal option"],
];
export const VISIT_OPTIONS: [string, string, number][] = [["weekly", "Every week", 4], ["fortnight", "Every two weeks", 2], ["monthly", "About once a month", 1], ["less", "Less often", 0.4]];
export const DRAW_OPTIONS: [string, string][] = [
  ["logo", "The JAKIM logo on display"],
  ["staff", "Muslim staff in the kitchen"],
  ["signature", "Halal versions of its well-known dishes"],
  ["price", "Prices like today"],
  ["delivery", "On Grab or Foodpanda"],
  ["friends", "Friends or reviews say it's good"],
  ["surau", "A surau or prayer space nearby"],
];
export const ORDER_OPTIONS: [string, string][] = [["pork", "Mostly pork dishes"], ["mixed", "A mix"], ["other", "Mostly non-pork dishes"], ["drinks", "Mostly drinks or snacks"]];
export const TASTE_OPTIONS: [string, string][] = [["same", "I'd come as often"], ["less", "I'd come less often"], ["stop", "I'd stop coming"]];
export const MIXED_OPTIONS: [string, string][] = [["often", "Yes, often"], ["sometimes", "Sometimes"], ["no", "No"]];

export interface Geo {
  lat: number;
  lon: number;
  accuracyM: number;
}

export type Verdict = "pay" | "check" | "reject";

export interface Flag {
  code: string;
  text: string;
  hard?: boolean; // a hard flag blocks payment whatever Gemini says
}

export interface SurveyResponse {
  id: string;
  surveyId: string;
  answers: Answers;
  phone: string; // Touch 'n Go / DuitNow mobile number, for payout only
  geo: Geo | null;
  distanceM: number | null;
  locationVerified: boolean;
  seconds: number;
  ipHash: string;
  deviceId: string;
  submittedAt: string;
  flags: Flag[];
  gemini: { verdict: Verdict; reason: string; model?: string } | null;
  trust: number; // 0–100
  verdict: Verdict; // system recommendation
  status: "pending" | "approved" | "rejected" | "paid"; // owner's decision
  paidAt?: string;
}

/** What the owner page gets for each answer (no IP hash or device id). */
export type OwnerResponse = Omit<SurveyResponse, "ipHash" | "deviceId">;

export const CHECK_ANSWER = "sometimes";
export const INTENT_OPTIONS = ["Very likely", "Likely", "Not sure", "Unlikely", "Very unlikely"];

export function normalisePhone(raw: string): string | null {
  const d = raw.replace(/[^\d+]/g, "").replace(/^\+/, "");
  const local = d.startsWith("60") ? "0" + d.slice(2) : d;
  return /^01\d{8,9}$/.test(local) ? local : null;
}

export function distanceM(lat1: number, lon1: number, lat2: number, lon2: number) {
  const R = 6371000, rad = Math.PI / 180;
  const dLat = (lat2 - lat1) * rad, dLon = (lon2 - lon1) * rad;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(a)));
}

/** Keep only known answers with allowed values (the phone page is public, so never trust what it sends). */
export function cleanAnswers(raw: Partial<Answers>): Answers {
  const ids = (opts: [string, ...unknown[]][]) => opts.map((o) => o[0]);
  const one = (v: unknown, allowed: string[]) => (typeof v === "string" && allowed.includes(v) ? v : undefined);
  const many = (v: unknown, allowed: string[], max = 8) => (Array.isArray(v) ? [...new Set(v.filter((x) => typeof x === "string" && allowed.includes(x)))].slice(0, max) : undefined);
  const band = Number.isInteger(raw.spendBand) && raw.spendBand! >= 0 && raw.spendBand! < SPEND_BANDS.length ? raw.spendBand! : undefined;
  const intent = Number.isInteger(raw.intent) && raw.intent! >= 0 && raw.intent! <= 4 ? raw.intent : undefined;
  const spend = band != null ? SPEND_BANDS[band][1] : Number.isFinite(Number(raw.spendRM)) && raw.spendRM != null ? Number(raw.spendRM) : undefined;
  return {
    religion: (one(raw.religion, ["muslim", "not-muslim", "skip"]) ?? "skip") as Religion,
    nearby: (one(raw.nearby, ["live", "work", "study", "passing", "no"]) ?? "no") as Nearby,
    often: (one(raw.often, ["weekly", "monthly", "rarely", "never"]) ?? "never") as Often,
    stayIfNoPork: one(raw.stayIfNoPork, ["yes", "maybe", "no"]) as Stay | undefined,
    intent,
    spendRM: spend,
    check: String(raw.check ?? "").slice(0, 20),
    comment: String(raw.comment ?? "").slice(0, 600),
    age: one(raw.age, ids(AGE_OPTIONS)),
    meals: many(raw.meals, ids(MEAL_OPTIONS)),
    how: many(raw.how, ids(HOW_OPTIONS)),
    spendBand: band,
    party: one(raw.party, ids(PARTY_OPTIONS)),
    halalRule: one(raw.halalRule, ids(HALAL_RULE_OPTIONS)),
    eatNow: one(raw.eatNow, ids(EAT_NOW_OPTIONS)),
    visits: one(raw.visits, ids(VISIT_OPTIONS)),
    draws: many(raw.draws, ids(DRAW_OPTIONS), 3),
    order: one(raw.order, ids(ORDER_OPTIONS)),
    tasteChange: one(raw.tasteChange, ids(TASTE_OPTIONS)),
    mixedGroup: one(raw.mixedGroup, ids(MIXED_OPTIONS)),
  };
}
