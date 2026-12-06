// Live scan of the area around the shop. Google Places first (through our server route, with ratings and
// review counts), OpenStreetMap (Overpass API) as the fallback. OWNER: chow.
// Finds food places (and whether they look halal) plus "demand drivers" the census misses:
// campuses, offices, malls, mosques, hospitals and train stations bring daytime crowds.

export type HalalStatus = "halal" | "likely" | "not-halal" | "unknown";

export interface Place {
  id: string;
  name: string;
  kind: string; // restaurant, fast_food, cafe, food_court, bar, pub
  cuisine: string;
  lat: number;
  lon: number;
  distanceM: number;
  halal: HalalStatus;
  halalReason: string;
  /** Google only: star rating, number of reviews (our stand-in for how busy a place is), price level. */
  rating?: number | null;
  reviews?: number | null;
  price?: string | null;
  alcohol?: boolean | null;
  group?: CuisineGroup;
  /** Google only: which meal slots the place is open for (see SLOTS), or null if hours unknown. */
  slots?: boolean[] | null;
}

// Meal slots used for the time-of-day demand curve. Hours are local time; supper runs past midnight.
export const SLOTS = [
  { id: "breakfast", label: "Breakfast", from: 7, to: 10 },
  { id: "lunch", label: "Lunch", from: 11, to: 14 },
  { id: "tea", label: "Tea", from: 15, to: 17 },
  { id: "dinner", label: "Dinner", from: 18, to: 21 },
  { id: "supper", label: "Supper", from: 22, to: 26 },
] as const;

interface Period { open: { day: number; hour: number; minute?: number }; close?: { day: number; hour: number; minute?: number } }

/** Google opening periods → open for each slot on at least 3 days of the week. */
export function slotsFromPeriods(periods: Period[] | undefined): boolean[] | null {
  if (!periods?.length) return null;
  const grid = Array.from({ length: 7 }, () => new Array<boolean>(24).fill(false));
  if (periods.length === 1 && !periods[0].close) grid.forEach((d) => d.fill(true)); // open 24 hours
  else for (const pr of periods) {
    if (!pr.close) continue;
    let t = pr.open.day * 24 + pr.open.hour;
    let end = pr.close.day * 24 + pr.close.hour + ((pr.close.minute ?? 0) > 0 ? 1 : 0);
    if (end <= t) end += 7 * 24;
    for (; t < end; t++) grid[Math.floor(t / 24) % 7][t % 24] = true;
  }
  return SLOTS.map((sl) => {
    let days = 0;
    for (let d = 0; d < 7; d++) {
      let open = 0;
      for (let h = sl.from; h < sl.to; h++) if (grid[(d + Math.floor(h / 24)) % 7][h % 24]) open++;
      if (open >= (sl.to - sl.from) / 2) days++;
    }
    return days >= 3;
  });
}

export type CuisineGroup = "chinese" | "malay" | "indian" | "western" | "cafe" | "japanese-korean" | "fast-food" | "other";

export const CUISINE_GROUP_LABELS: Record<CuisineGroup, string> = {
  chinese: "Chinese / kopitiam",
  malay: "Malay / Indonesian",
  indian: "Indian / mamak",
  western: "Western",
  cafe: "Cafe / coffee",
  "japanese-korean": "Japanese / Korean / Thai",
  "fast-food": "Fast food",
  other: "Other",
};

function groupFrom(t: string): CuisineGroup | null {
  if (/fast_food|fast food|burger|kfc|mcdonald|texas chicken|marrybrown|pizza/.test(t)) return "fast-food";
  if (/japanese|korean|thai|sushi|ramen|izakaya|tom ?yam/.test(t)) return "japanese-korean";
  if (/malaysian|malay|indonesian|nasi|ayam|warung|kedai makan|selera|satay|lemak|sarawak|laksa/.test(t)) return "malay";
  if (/indian|mamak|banana leaf|briyani|biryani|tandoor|roti|nasi kandar|thosai|pakistani/.test(t)) return "indian";
  if (/chinese|cantonese|hakka|hainan|dim ?sum|kopitiam|zi ?char|wantan|wan tan|chicken rice|char kuey|bak |claypot|dumpling|hot ?pot|steamboat|mala/.test(t)) return "chinese";
  if (/cafe|coffee|bakery|dessert|tea|boba|bubble/.test(t)) return "cafe";
  if (/western|steak|italian|american|grill|bistro|pasta|bar|pub/.test(t)) return "western";
  return null;
}

/** The place type (from Google or OpenStreetMap) decides first; the name only when the type is generic. */
export function cuisineGroupOf(type: string, name: string, cuisine: string): CuisineGroup {
  return groupFrom(`${type} ${cuisine}`.toLowerCase()) ?? groupFrom(name.toLowerCase()) ?? "other";
}

export interface Driver {
  id: string;
  name: string;
  type: DriverType;
  lat: number;
  lon: number;
  distanceM: number;
}

export type DriverType = "campus" | "school" | "office" | "mall" | "mosque" | "hospital" | "station";

export const DRIVER_LABELS: Record<DriverType, string> = {
  campus: "Universities and colleges",
  school: "Schools",
  office: "Office buildings",
  mall: "Malls",
  mosque: "Mosques and surau",
  hospital: "Hospitals and clinics",
  station: "Train and bus stations",
};

export interface AreaScan {
  lat: number;
  lon: number;
  radiusM: number;
  fetchedAt: string;
  places: Place[];
  drivers: Driver[];
  source: "google" | "live" | "snapshot";
}

const OVERPASS = ["https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter"];

function query(lat: number, lon: number, r: number) {
  const a = `(around:${r},${lat},${lon})`;
  return `[out:json][timeout:40];(
nwr${a}[amenity~"^(restaurant|fast_food|cafe|food_court|bar|pub)$"];
nwr${a}[amenity~"^(university|college)$"];
nwr${a}[amenity=school];
nwr${a}[office];nwr${a}[building=office];
nwr${a}[shop=mall];
nwr${a}[amenity=place_of_worship][religion=muslim];
nwr${a}[amenity~"^(hospital|clinic)$"];
nwr${a}[railway=station];nwr${a}[public_transport=station];
);out tags center;`;
}

interface GRaw {
  id: string;
  displayName?: { text: string };
  location?: { latitude: number; longitude: number };
  rating?: number;
  userRatingCount?: number;
  priceLevel?: string;
  primaryType?: string;
  primaryTypeDisplayName?: { text: string };
  servesBeer?: boolean;
  servesWine?: boolean;
  driverType?: string;
  regularOpeningHours?: { periods?: Period[] };
}

const PRICE: Record<string, string> = { PRICE_LEVEL_FREE: "Free", PRICE_LEVEL_INEXPENSIVE: "$", PRICE_LEVEL_MODERATE: "$$", PRICE_LEVEL_EXPENSIVE: "$$$", PRICE_LEVEL_VERY_EXPENSIVE: "$$$$" };

/** Google Places through /api/places. Throws if the server has no key or Google fails. */
export async function scanGoogle(lat: number, lon: number, radiusM: number, cuisine: string): Promise<AreaScan> {
  const res = await fetch("/api/places", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ lat, lon, radiusM, cuisine }) });
  if (!res.ok) throw new Error(`places ${res.status}`);
  const j = (await res.json()) as { places: GRaw[]; drivers: GRaw[] };
  const places: Place[] = [];
  for (const g of j.places) {
    if (!g.location) continue;
    const d = Math.round(distance(lat, lon, g.location.latitude, g.location.longitude));
    if (d > radiusM) continue; // text searches can return places outside the circle
    const name = g.displayName?.text ?? "Unnamed";
    const type = (g.primaryType ?? "restaurant").replace(/_/g, " ");
    const cuisine = g.primaryTypeDisplayName?.text ?? type;
    const alcohol = g.servesBeer || g.servesWine ? true : g.servesBeer === false && g.servesWine === false ? false : null;
    const [halal, halalReason] = googleHalal(name, g.primaryType ?? "", alcohol);
    places.push({
      id: `g/${g.id}`, name, kind: type, cuisine, lat: g.location.latitude, lon: g.location.longitude, distanceM: d, halal, halalReason,
      rating: g.rating ?? null, reviews: g.userRatingCount ?? 0, price: g.priceLevel ? PRICE[g.priceLevel] ?? null : null, alcohol,
      group: cuisineGroupOf(g.primaryType ?? "", name, ""),
      slots: slotsFromPeriods(g.regularOpeningHours?.periods),
    });
  }
  const drivers: Driver[] = [];
  for (const g of j.drivers) {
    if (!g.location || !g.driverType) continue;
    const d = Math.round(distance(lat, lon, g.location.latitude, g.location.longitude));
    if (d > radiusM) continue;
    drivers.push({ id: `g/${g.id}`, name: g.displayName?.text ?? "", type: g.driverType as DriverType, lat: g.location.latitude, lon: g.location.longitude, distanceM: d });
  }
  places.sort((a, b) => a.distanceM - b.distanceM);
  drivers.sort((a, b) => a.distanceM - b.distanceM);
  if (!places.length) throw new Error("no places");
  return { lat, lon, radiusM, fetchedAt: new Date().toISOString(), places, drivers, source: "google" };
}

function googleHalal(name: string, type: string, alcohol: boolean | null): [HalalStatus, string] {
  if (/halal/i.test(name)) return ["halal", "Says halal in its name"];
  if (HALAL_CHAINS.test(name)) return ["halal", "JAKIM-certified chain"];
  if (alcohol) return ["not-halal", "Serves beer or wine (Google)"];
  if (NON_HALAL.test(name)) return ["not-halal", "Name suggests pork or alcohol"];
  if (/malaysian|indonesian|middle_eastern|turkish|pakistani|afghani|lebanese/.test(type) || MUSLIM_NAMES.test(name)) return ["likely", "Malay, Middle-Eastern or Muslim-run by name or type"];
  return ["unknown", alcohol === false ? "No alcohol listed, but not enough to tell" : "Not enough information"];
}

/** Google first, then OpenStreetMap. */
export async function scanArea(lat: number, lon: number, radiusM: number, cuisine = ""): Promise<AreaScan> {
  try {
    return await scanGoogle(lat, lon, radiusM, cuisine);
  } catch {
    return scanOsm(lat, lon, radiusM);
  }
}

export async function scanOsm(lat: number, lon: number, radiusM: number): Promise<AreaScan> {
  let lastErr: unknown;
  for (const url of OVERPASS) {
    try {
      const res = await fetch(url, { method: "POST", body: "data=" + encodeURIComponent(query(lat, lon, radiusM)), headers: { "content-type": "application/x-www-form-urlencoded" } });
      if (!res.ok) throw new Error(`overpass ${res.status}`);
      const json = (await res.json()) as { elements: OsmEl[] };
      return parse(json.elements, lat, lon, radiusM, "live");
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr;
}

interface OsmEl {
  type: string;
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
}

export function parse(els: OsmEl[], lat: number, lon: number, radiusM: number, source: AreaScan["source"]): AreaScan {
  const places: Place[] = [];
  const drivers: Driver[] = [];
  const seenOffice = new Set<string>();
  for (const e of els) {
    const t = e.tags ?? {};
    const la = e.lat ?? e.center?.lat;
    const lo = e.lon ?? e.center?.lon;
    if (la == null || lo == null) continue;
    const d = Math.round(distance(lat, lon, la, lo));
    const id = `${e.type}/${e.id}`;
    const name = t.name || t["name:en"] || t.brand || "";
    const amenity = t.amenity ?? "";
    if (/^(restaurant|fast_food|cafe|food_court|bar|pub)$/.test(amenity)) {
      const [halal, halalReason] = ruleHalal(name, t);
      const cuisine = (t.cuisine ?? "").replace(/_/g, " ").replace(/;/g, ", ");
      places.push({ id, name: name || `Unnamed ${amenity.replace("_", " ")}`, kind: amenity, cuisine, lat: la, lon: lo, distanceM: d, halal, halalReason, group: cuisineGroupOf(amenity, name, cuisine) });
      continue;
    }
    const type: DriverType | null =
      /^(university|college)$/.test(amenity) ? "campus" :
      amenity === "school" ? "school" :
      t.shop === "mall" ? "mall" :
      amenity === "place_of_worship" ? "mosque" :
      /^(hospital|clinic)$/.test(amenity) ? "hospital" :
      t.railway === "station" || t.public_transport === "station" ? "station" :
      t.office || t.building === "office" ? "office" : null;
    if (!type) continue;
    if (type === "office") {
      const k = name || id;
      if (seenOffice.has(k)) continue;
      seenOffice.add(k);
    }
    drivers.push({ id, name: name || DRIVER_LABELS[type].replace(/s$/, ""), type, lat: la, lon: lo, distanceM: d });
  }
  places.sort((a, b) => a.distanceM - b.distanceM);
  drivers.sort((a, b) => a.distanceM - b.distanceM);
  return { lat, lon, radiusM, fetchedAt: new Date().toISOString(), places, drivers, source };
}

// JAKIM-certified chains in Malaysia (brand-level certification, checked against brand halal statements).
const HALAL_CHAINS = /\b(kfc|mcdonald|burger king|pizza hut|domino|subway|texas chicken|marrybrown|a&w|4fingers|jollibee|nando|secret recipe|sushi king|tealive|zus|starbucks|coffee bean|mixue|chatime|old town|oldtown|papparich|the chicken rice shop|kenny rogers|dunkin|baskin|llaollao|family ?mart|sukiya|tutti frutti|richiamo|daily fresh)\b/i;
const MUSLIM_NAMES = /\b(nasi|restoran .*maju|maju|mamak|ayam gepuk|warung|kedai makan|medan selera|gerai|mee rebus|satay|sate|roti canai|tomyam|tom yam|kak|mak|pak|abang|bistro arab|arabic|halal|nasi kandar|lemak|briyani|biryani|mandi|kebab|shawarma|bakso|soto|ikan bakar|masakan|selera)\b/i;
const NON_HALAL = /\b(pork|babi|bak kut teh|char siu|siu yuk|claypot|dim sum|beer|brewery|wine|izakaya|yakiniku|korean bbq|hotpot|steamboat|lok lok)\b/i;

function ruleHalal(name: string, t: Record<string, string>): [HalalStatus, string] {
  const tag = t["diet:halal"];
  if (tag === "yes" || tag === "only") return ["halal", "Tagged halal on OpenStreetMap"];
  if (tag === "no") return ["not-halal", "Tagged not halal on OpenStreetMap"];
  if (t.amenity === "bar" || t.amenity === "pub") return ["not-halal", "Bar or pub"];
  if (HALAL_CHAINS.test(name) || HALAL_CHAINS.test(t.brand ?? "")) return ["halal", "JAKIM-certified chain"];
  const cuisine = t.cuisine ?? "";
  if (/malay|indonesian|arab|middle_eastern|turkish|pakistani|indian_muslim|mamak|persian/.test(cuisine)) return ["likely", `Cuisine: ${cuisine.replace(/_/g, " ")}`];
  if (NON_HALAL.test(name)) return ["not-halal", "Name suggests pork or alcohol"];
  if (MUSLIM_NAMES.test(name)) return ["likely", "Name suggests a Malay or Muslim-run place"];
  if (t.amenity === "food_court") return ["likely", "Food courts usually have halal stalls"];
  return ["unknown", "Not enough information"];
}

export function distance(lat1: number, lon1: number, lat2: number, lon2: number) {
  const R = 6371000, rad = Math.PI / 180;
  const dLat = (lat2 - lat1) * rad, dLon = (lon2 - lon1) * rad;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

/** Address search through OpenStreetMap Nominatim (light use only). */
export async function geocode(q: string): Promise<{ lat: number; lon: number; label: string; district?: string; state?: string } | null> {
  const res = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=1&countrycodes=my&q=${encodeURIComponent(q)}`);
  if (!res.ok) return null;
  const j = (await res.json()) as { lat: string; lon: string; display_name: string; address?: Record<string, string> }[];
  if (!j[0]) return null;
  const a = j[0].address ?? {};
  return { lat: +j[0].lat, lon: +j[0].lon, label: j[0].display_name, district: a.city_district || a.suburb || a.city || a.town || a.county, state: a.state };
}

export interface CuisineSummary {
  cuisine: string;
  halal: number;
  total: number;
}

export function summarise(scan: AreaScan) {
  const p = scan.places;
  const count = (s: HalalStatus) => p.filter((x) => x.halal === s).length;
  const drivers = Object.fromEntries(Object.keys(DRIVER_LABELS).map((k) => [k, scan.drivers.filter((d) => d.type === k).length])) as Record<DriverType, number>;
  const byCuisine = new Map<string, CuisineSummary>();
  for (const x of p) {
    for (const c of (x.cuisine || "unspecified").split(", ")) {
      const s = byCuisine.get(c) ?? { cuisine: c, halal: 0, total: 0 };
      s.total++;
      if (x.halal === "halal" || x.halal === "likely") s.halal++;
      byCuisine.set(c, s);
    }
  }
  return {
    total: p.length,
    halal: count("halal"),
    likely: count("likely"),
    notHalal: count("not-halal"),
    unknown: count("unknown"),
    halalShare: p.length ? (count("halal") + count("likely")) / p.length : null,
    within500: p.filter((x) => x.distanceM <= 500).length,
    halalWithin500: p.filter((x) => x.distanceM <= 500 && (x.halal === "halal" || x.halal === "likely")).length,
    drivers,
    cuisines: [...byCuisine.values()].filter((c) => c.cuisine !== "unspecified").sort((a, b) => b.total - a.total),
  };
}

// Map and legend colours (kept here so pages can use them without loading Leaflet).
export const HALAL_COLORS: Record<HalalStatus, string> = {
  halal: "#0b6b43",
  likely: "#4f9d6f",
  "not-halal": "#b3261e",
  unknown: "#8a8f8c",
};
export const DRIVER_COLOR = "#b8860b";
