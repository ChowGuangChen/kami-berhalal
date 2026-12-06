import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
// Server-side Google Places scan. The key (GOOGLE_MAPS_API_KEY in .env.local) never reaches the browser.
// POST { lat, lon, radiusM, cuisine? } → { places: GPlace[], drivers: GDriver[] }


const NEARBY = "https://places.googleapis.com/v1/places:searchNearby";
const TEXT = "https://places.googleapis.com/v1/places:searchText";
const FOOD_FIELDS = [
  "id", "displayName", "location", "rating", "userRatingCount", "priceLevel", "primaryType",
  "primaryTypeDisplayName", "types", "servesBeer", "servesWine", "businessStatus", "regularOpeningHours.periods",
].map((f) => "places." + f).join(",");
const DRIVER_FIELDS = ["id", "displayName", "location", "primaryType", "userRatingCount"].map((f) => "places." + f).join(",");

// Each Nearby call returns at most 20 places, so we ask several overlapping questions and merge.
const FOOD_QUERIES: { types: string[]; rank?: "POPULARITY" | "DISTANCE" }[] = [
  { types: ["restaurant"], rank: "POPULARITY" },
  { types: ["restaurant"], rank: "DISTANCE" },
  { types: ["fast_food_restaurant"] },
  { types: ["chinese_restaurant"] },
  { types: ["malaysian_restaurant", "indonesian_restaurant", "indian_restaurant"] },
  { types: ["cafe", "coffee_shop"] },
  { types: ["food_court"] },
  { types: ["japanese_restaurant", "korean_restaurant", "thai_restaurant"] },
];
const DRIVER_QUERIES: Record<string, string[]> = {
  campus: ["university"],
  school: ["school", "primary_school", "secondary_school"],
  office: ["corporate_office"],
  mall: ["shopping_mall"],
  mosque: ["mosque"],
  hospital: ["hospital"],
  station: ["train_station", "subway_station", "transit_station", "bus_station"],
};

interface GRaw {
  id: string;
  displayName?: { text: string };
  location?: { latitude: number; longitude: number };
  rating?: number;
  userRatingCount?: number;
  priceLevel?: string;
  primaryType?: string;
  primaryTypeDisplayName?: { text: string };
  types?: string[];
  servesBeer?: boolean;
  servesWine?: boolean;
  businessStatus?: string;
  driverType?: string;
}

async function call(url: string, key: string, fields: string, body: object): Promise<GRaw[]> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": key, "x-goog-fieldmask": fields },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`places ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return ((await res.json()) as { places?: GRaw[] }).places ?? [];
}

// Results are cached on disk for a week so repeated demo scans don't use up the daily Google quota.
const CACHE_DIR = path.join(process.cwd(), ".places-cache");
const WEEK = 7 * 24 * 3600 * 1000;

// Text Search fallback when Nearby Search hits its daily limit (separate quota).
const FOOD_TEXT = ["restaurant", "chinese restaurant", "halal restaurant", "malay restaurant", "indian restaurant mamak", "cafe coffee", "western restaurant", "japanese korean thai restaurant", "food court"];
const DRIVER_TEXT: Record<string, string> = { campus: "university college", school: "school", office: "office tower corporate office", mall: "shopping mall", mosque: "masjid surau", hospital: "hospital clinic", station: "LRT MRT train station" };

export async function POST(req: Request) {
  const key = process.env.GOOGLE_MAPS_API_KEY;
  if (!key) return Response.json({ error: "no-key" }, { status: 501 });
  const { lat, lon, radiusM, cuisine } = (await req.json()) as { lat: number; lon: number; radiusM: number; cuisine?: string };
  const file = path.join(CACHE_DIR, `${lat.toFixed(4)}_${lon.toFixed(4)}_${radiusM}_${(cuisine || "any").replace(/\W/g, "")}_v2.json`);
  try {
    const c = JSON.parse(await readFile(file, "utf8")) as { at: number; data: object };
    if (Date.now() - c.at < WEEK) return Response.json({ ...c.data, cached: new Date(c.at).toISOString() });
  } catch { /* no cache */ }

  const r = Math.min(5000, radiusM);
  const circle = { circle: { center: { latitude: lat, longitude: lon }, radius: r } };
  const dLat = r / 111320, dLon = r / (111320 * Math.cos((lat * Math.PI) / 180));
  const rect = { rectangle: { low: { latitude: lat - dLat, longitude: lon - dLon }, high: { latitude: lat + dLat, longitude: lon + dLon } } };
  const errors: string[] = [];
  let nearbyBlocked = false;
  const safe = (p: Promise<GRaw[]>) => p.catch((e: Error) => { errors.push(e.message.slice(0, 120)); if (/ 429/.test(e.message)) nearbyBlocked = true; return [] as GRaw[]; });
  const text = (q: string, fields: string) => call(TEXT, key, fields, { textQuery: q, pageSize: 20, locationRestriction: rect }).catch((e: Error) => { errors.push(e.message.slice(0, 120)); return [] as GRaw[]; });

  const food = FOOD_QUERIES.map((q) =>
    safe(call(NEARBY, key, FOOD_FIELDS, { includedTypes: q.types, maxResultCount: 20, rankPreference: q.rank ?? "POPULARITY", locationRestriction: circle })),
  );
  const c = (cuisine || "").trim();
  const texts = c ? [`${c} restaurant`, `halal ${c} restaurant`, `${c} food`] : [];
  for (const t of texts) food.push(text(t, FOOD_FIELDS));
  const drivers = Object.entries(DRIVER_QUERIES).map(([type, types]) =>
    safe(call(NEARBY, key, DRIVER_FIELDS, { includedTypes: types, maxResultCount: 20, rankPreference: "DISTANCE", locationRestriction: circle })).then((ps) => ps.map((p) => ({ ...p, driverType: type }))),
  );
  let [foodLists, driverLists] = await Promise.all([Promise.all(food), Promise.all(drivers)]);

  if (nearbyBlocked) {
    foodLists = foodLists.concat(await Promise.all(FOOD_TEXT.map((q) => text(q, FOOD_FIELDS))));
    driverLists = await Promise.all(Object.entries(DRIVER_TEXT).map(([type, q]) => text(q, DRIVER_FIELDS).then((ps) => ps.map((p) => ({ ...p, driverType: type })))));
  }

  const uniq = (xs: GRaw[]) => [...new Map(xs.map((x) => [x.id, x])).values()];
  const places = uniq(foodLists.flat()).filter((p) => p.businessStatus !== "CLOSED_PERMANENTLY");
  const drv = uniq(driverLists.flat());
  if (!places.length && errors.length) return Response.json({ error: errors[0] }, { status: 502 });
  const data = { places, drivers: drv, errors: errors.length ? [`${errors.length} Google requests failed${nearbyBlocked ? " (daily Nearby Search limit reached, used Text Search instead)" : ""}`] : [] };
  if (places.length > 30) {
    try { await mkdir(CACHE_DIR, { recursive: true }); await writeFile(file, JSON.stringify({ at: Date.now(), data })); } catch { /* read-only host */ }
  }
  return Response.json(data);
}
