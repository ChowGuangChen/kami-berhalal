// Phase 1: business details for the viability estimate. OWNER: chow.
// Turns the shared profile plus a few viability-only answers into the facts later phases use.

import type { BusinessProfile, ViabilityInputs } from "@/lib/types";

export const EMPTY_INPUTS: ViabilityInputs = {
  daysOpenPerWeek: null,
  customersPerDay: null,
  avgSpendRM: null,
  grossMarginShare: null,
  muslimCustomerShareNow: null,
  servesPork: false,
  servesAlcohol: false,
  nonHalalRevenueShare: null,
  loyalCustomerLossShare: null,
  substitutionShare: null,
};

// Fictional answers that go with SAMPLE_PROFILE (Restoran Sedap Selalu, RM 45k/month).
export const SAMPLE_INPUTS: ViabilityInputs = {
  daysOpenPerWeek: 6,
  customersPerDay: 125,
  avgSpendRM: 14,
  grossMarginShare: 0.6,
  muslimCustomerShareNow: 0.15,
  servesPork: true,
  servesAlcohol: false,
  nonHalalRevenueShare: 0.12,
  loyalCustomerLossShare: 0.05,
  substitutionShare: 0.7,
};

// ---------- Menu screening ----------

export type MenuFlag = "non-halal" | "check" | "ok";

export interface MenuItemCheck {
  item: string;
  flag: MenuFlag;
  reason: string;
}

// Words that mean an item cannot stay on a certified menu as it is.
const NON_HALAL: [RegExp, string][] = [
  [/\b(pork|babi|bacon|ham|lard|minyak babi|char ?siu|char ?siew|cha ?siu|siu ?yuk|siew ?yoke|siu ?bao|siew ?pau|siew ?pow|bak ?kut ?teh|lap ?cheong|lup ?cheong|chinese sausage|pepperoni|salami|chorizo|prosciutto)\b/i, "pork or lard"],
  [/\b(beer|wine|sake|soju|whisky|whiskey|vodka|rum|gin|brandy|liquor|arak|tuak|todi|toddy|cocktail|shaoxing|hua ?tiao|mirin)\b/i, "alcohol or cooking wine"],
];
// Dishes that are often made with pork, lard or wine in Malaysia. The owner should check the recipe.
const CHECK: [RegExp, string][] = [
  [/\b(char kuey teow|char kway teow|ckt|wantan|wonton|won ton|hokkien mee|loh mee|pan mee|yong tau foo|dim sum|siu mai|siew mai|har gow|chee cheong fun|bao|pau|claypot|herbal soup|drunken)\b/i, "often cooked with lard, char siu or wine: check the recipe"],
  [/\b(gelatin|gelatine|marshmallow|vanilla extract|rum and raisin|tiramisu)\b/i, "may contain non-halal gelatin or alcohol: check the label"],
];

export function screenMenu(items: string[]): MenuItemCheck[] {
  return items
    .map((i) => i.trim())
    .filter(Boolean)
    .map((item) => {
      for (const [re, reason] of NON_HALAL) if (re.test(item)) return { item, flag: "non-halal" as const, reason };
      for (const [re, reason] of CHECK) if (re.test(item)) return { item, flag: "check" as const, reason };
      return { item, flag: "ok" as const, reason: "no obvious non-halal ingredient in the name" };
    });
}

// ---------- Business size ----------

// JAKIM size bands by yearly sales, as used for catering and convention-centre fees:
// small under RM 500k, medium RM 500k to RM 5m, large over RM 5m.
// Source: https://mishu.my/blog/business-licenses/apply-halal-restaurant/ (summarising the JAKIM fee schedule)
export type BusinessSize = "small" | "medium" | "large";

export function businessSize(annualSalesRM: number | null): BusinessSize | null {
  if (annualSalesRM == null) return null;
  return annualSalesRM < 500_000 ? "small" : annualSalesRM <= 5_000_000 ? "medium" : "large";
}

// ---------- Derived facts ----------

export interface BusinessFacts {
  monthlyRevenueRM: number | null;
  monthlyRevenueSource: "profile" | "customers × spend" | null;
  monthlyCustomers: number | null;
  avgSpendRM: number | null;
  daysOpenPerMonth: number;
  grossMarginShare: number;
  grossMarginSource: "owner" | "default";
  netMarginShare: number | null;
  annualSalesRM: number | null;
  size: BusinessSize | null;
  staff: number;
  muslimStaff: number;
  muslimCustomerShareNow: number | null;
  menu: MenuItemCheck[];
  droppedSalesRM: number; // monthly sales from items that must be dropped
  substitutionShare: number;
  revenueToReplaceRM: number; // part of those sales that is lost (not spent on other dishes)
  customersAtRiskPerMonth: number; // existing customers who may stop coming
  revenueAtRiskRM: number; // total monthly sales at risk from switching
  missing: { field: string; why: string }[];
}

const DEFAULT_GROSS_MARGIN = 0.6;
export const DEFAULT_SUBSTITUTION = 0.7; // assumption: most customers who stay order another dish instead // typical Malaysian restaurant food cost of about 30–40% of sales

export function deriveFacts(profile: BusinessProfile, inp: ViabilityInputs): BusinessFacts {
  const days = inp.daysOpenPerWeek ?? 6;
  const daysOpenPerMonth = Math.round(days * 4.33);
  const fromCustomers = inp.customersPerDay != null && inp.avgSpendRM != null ? inp.customersPerDay * inp.avgSpendRM * daysOpenPerMonth : null;
  const monthlyRevenueRM = profile.monthlyRevenueRM ?? fromCustomers;
  const avgSpendRM =
    inp.avgSpendRM ?? (profile.monthlyRevenueRM != null && inp.customersPerDay ? profile.monthlyRevenueRM / (inp.customersPerDay * daysOpenPerMonth) : null);
  const monthlyCustomers =
    inp.customersPerDay != null ? inp.customersPerDay * daysOpenPerMonth : monthlyRevenueRM != null && avgSpendRM ? monthlyRevenueRM / avgSpendRM : null;
  const grossMarginShare = inp.grossMarginShare ?? DEFAULT_GROSS_MARGIN;
  const netMarginShare =
    profile.monthlyRevenueRM && profile.monthlyExpensesRM != null ? (profile.monthlyRevenueRM - profile.monthlyExpensesRM) / profile.monthlyRevenueRM : null;
  const annualSalesRM = monthlyRevenueRM != null ? monthlyRevenueRM * 12 : null;
  const staff = profile.employees.length;
  const menu = screenMenu(profile.menuItems);

  const nonHalalShare = inp.nonHalalRevenueShare ?? (inp.servesPork || inp.servesAlcohol ? 0.1 : 0);
  const droppedSalesRM = (monthlyRevenueRM ?? 0) * nonHalalShare;
  const substitutionShare = inp.substitutionShare ?? DEFAULT_SUBSTITUTION;
  const revenueToReplaceRM = droppedSalesRM * (1 - substitutionShare);
  const lossShare = inp.loyalCustomerLossShare ?? 0;
  const customersAtRiskPerMonth = Math.round((monthlyCustomers ?? 0) * lossShare);
  // Customers who leave take their whole bill; pork/alcohol sales are counted once (some overlap with leavers).
  const revenueAtRiskRM = revenueToReplaceRM + Math.max(0, (monthlyRevenueRM ?? 0) - revenueToReplaceRM) * lossShare;

  const missing: BusinessFacts["missing"] = [];
  if (monthlyRevenueRM == null) missing.push({ field: "Monthly revenue, or customers per day and average bill", why: "needed for every money figure" });
  if (inp.customersPerDay == null) missing.push({ field: "Customers per day", why: "turns new-customer estimates into revenue" });
  if (inp.grossMarginShare == null) missing.push({ field: "Gross margin", why: `using a typical ${Math.round(DEFAULT_GROSS_MARGIN * 100)}% until you set it` });
  if (inp.muslimCustomerShareNow == null) missing.push({ field: "Muslim share of today's customers", why: "shows how much room there is to grow" });
  if (!profile.district) missing.push({ field: "District", why: "picks the population data in step 3" });
  if ((inp.servesPork || inp.servesAlcohol) && inp.nonHalalRevenueShare == null)
    missing.push({ field: "Sales from pork or alcohol items", why: "using 10% until you set it" });

  return {
    monthlyRevenueRM,
    monthlyRevenueSource: profile.monthlyRevenueRM != null ? "profile" : fromCustomers != null ? "customers × spend" : null,
    monthlyCustomers,
    avgSpendRM,
    daysOpenPerMonth,
    grossMarginShare,
    grossMarginSource: inp.grossMarginShare == null ? "default" : "owner",
    netMarginShare,
    annualSalesRM,
    size: businessSize(annualSalesRM),
    staff,
    muslimStaff: profile.employees.filter((e) => e.isMuslim).length,
    muslimCustomerShareNow: inp.muslimCustomerShareNow,
    menu,
    droppedSalesRM,
    substitutionShare,
    revenueToReplaceRM,
    customersAtRiskPerMonth,
    revenueAtRiskRM,
    missing,
  };
}

// ---------- Pre-filled answers ----------
// Everything the estimate needs, guessed from the profile so the owner only confirms or picks.

const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];

/** Days open per week from "Mon–Sat 11:00–22:00, Sun closed", "Mon–Sat, 11:00–22:00" or "Daily". */
export function daysOpenFromHours(hours: string): number | null {
  if (!hours.trim()) return null;
  if (/daily|every ?day|24 hours/i.test(hours) && !/closed/i.test(hours)) return 7;
  const open = new Set<number>();
  for (const seg of hours.split(/[,;]/)) {
    if (/closed/i.test(seg)) continue;
    for (const m of seg.matchAll(/\b(mon|tue|wed|thu|fri|sat|sun)[a-z]*\.?(?:\s*(?:[–-]|to)\s*(mon|tue|wed|thu|fri|sat|sun)[a-z]*)?/gi)) {
      const a = DAYS.indexOf(m[1].toLowerCase());
      const b = m[2] ? DAYS.indexOf(m[2].toLowerCase()) : a;
      for (let i = a; ; i = (i + 1) % 7) { open.add(i); if (i === b) break; }
    }
  }
  return open.size || null;
}

const BILL_BY_PRICE: Record<number, number> = { 1: 12, 2: 28, 3: 60, 4: 110 };
const BILL_BY_TYPE: Record<string, number> = { "food-stall": 10, cafe: 18, bakery: 12, restaurant: 18, catering: 25, other: 15 };

export type InputSource = "profile" | "google" | "guess";

export function defaultInputs(profile: BusinessProfile): { inputs: ViabilityInputs; source: Partial<Record<keyof ViabilityInputs, InputSource>> } {
  const source: Partial<Record<keyof ViabilityInputs, InputSource>> = {};
  const hoursDays = daysOpenFromHours(profile.openingHours);
  const days = hoursDays ?? 6;
  source.daysOpenPerWeek = hoursDays ? "profile" : "guess";
  const bill = profile.priceLevel ? BILL_BY_PRICE[profile.priceLevel] : BILL_BY_TYPE[profile.type] ?? 15;
  source.avgSpendRM = profile.priceLevel ? "google" : "guess";
  let customers: number | null = null;
  if (profile.monthlyRevenueRM) { customers = Math.round(profile.monthlyRevenueRM / (bill * days * 4.33)); source.customersPerDay = "profile"; }
  else if (profile.seats) { customers = Math.round(profile.seats * 2.5); source.customersPerDay = "guess"; }
  // Rough: about 2 in 100 customers leave a Google review, over about 5 years of trading.
  else if (profile.reviews) { customers = Math.min(400, Math.max(20, Math.round(profile.reviews / 1825 / 0.02 / 5) * 5)); source.customersPerDay = "guess"; }
  else { customers = { "food-stall": 100, cafe: 60, bakery: 60, restaurant: 80, catering: 40, other: 60 }[profile.type] ?? 60; source.customersPerDay = "guess"; }
  const menu = screenMenu(profile.menuItems);
  const porkOnMenu = menu.some((m) => m.flag === "non-halal" && m.reason.startsWith("pork"));
  const wineOnMenu = menu.some((m) => m.flag === "non-halal" && m.reason.startsWith("alcohol"));
  const pork = profile.servesPork ?? (porkOnMenu || menu.some((m) => m.flag === "check"));
  const alcohol = profile.servesAlcohol ?? wineOnMenu;
  source.servesPork = profile.servesPork != null ? "profile" : "guess";
  source.servesAlcohol = profile.servesAlcohol != null ? "google" : "guess";
  const flagged = menu.filter((m) => m.flag !== "ok").length;
  const nonHalal = pork || alcohol ? Math.min(0.5, Math.max(0.05, menu.length ? (flagged / menu.length) * 0.5 : 0.1)) : 0;
  source.nonHalalRevenueShare = "guess";
  for (const k of ["grossMarginShare", "muslimCustomerShareNow", "loyalCustomerLossShare", "substitutionShare"] as const) source[k] = "guess";
  return {
    inputs: {
      daysOpenPerWeek: days,
      customersPerDay: customers,
      avgSpendRM: bill,
      grossMarginShare: 0.6,
      muslimCustomerShareNow: pork ? 0.05 : 0.2,
      servesPork: pork,
      servesAlcohol: alcohol,
      nonHalalRevenueShare: Math.round(nonHalal * 100) / 100,
      loyalCustomerLossShare: pork ? 0.05 : 0.02,
      substitutionShare: DEFAULT_SUBSTITUTION,
    },
    source,
  };
}

/** The answers the estimate uses: the owner's confirmed choices on top of the pre-filled ones. */
export function inputsFor(profile: BusinessProfile, saved: ViabilityInputs | null): ViabilityInputs {
  const d = defaultInputs(profile).inputs;
  if (!saved) return d;
  const out = { ...d };
  for (const k of Object.keys(saved) as (keyof ViabilityInputs)[]) if (saved[k] != null) (out as Record<string, unknown>)[k] = saved[k];
  return out;
}
