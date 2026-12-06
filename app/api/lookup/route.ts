// Shop-name lookup for the business profile. Google Places Text Search, server-side (the key stays here).
// POST { query } → { candidates: Candidate[] }

export interface Candidate {
  placeId: string;
  name: string;
  address: string;
  state: string;
  district: string;
  lat: number;
  lon: number;
  type: string; // Google's own label, e.g. "Chinese Restaurant"
  priceLevel: number | null;
  rating: number | null;
  reviews: number | null;
  hours: string; // compact, e.g. "Mon–Sat 11:00–22:00, Sun closed"
  phone: string | null;
  website: string | null;
  servesAlcohol: boolean | null;
  summary: string | null;
}

const FIELDS = [
  "id", "displayName", "formattedAddress", "addressComponents", "location", "primaryTypeDisplayName", "primaryType",
  "priceLevel", "rating", "userRatingCount", "regularOpeningHours.weekdayDescriptions", "nationalPhoneNumber",
  "websiteUri", "servesBeer", "servesWine", "editorialSummary",
].map((f) => "places." + f).join(",");

const PRICE: Record<string, number> = { PRICE_LEVEL_INEXPENSIVE: 1, PRICE_LEVEL_MODERATE: 2, PRICE_LEVEL_EXPENSIVE: 3, PRICE_LEVEL_VERY_EXPENSIVE: 4 };
const STATES: Record<string, string> = { "Kuala Lumpur": "W.P. Kuala Lumpur", "Federal Territory of Kuala Lumpur": "W.P. Kuala Lumpur", Putrajaya: "W.P. Putrajaya", Labuan: "W.P. Labuan", Penang: "Pulau Pinang", Malacca: "Melaka" };

/** "Monday: 11:00 AM – 10:00 PM" ×7 → "Mon–Sat 11:00–22:00, Sun closed" */
export function compactHours(lines: string[] | undefined): string {
  if (!lines?.length) return "";
  const to24 = (t: string) => {
    const m = t.trim().match(/(\d{1,2})(?::(\d{2}))?\s*(AM|PM)?/i);
    if (!m) return t.trim();
    let h = +m[1];
    if (m[3]?.toUpperCase() === "PM" && h < 12) h += 12;
    if (m[3]?.toUpperCase() === "AM" && h === 12) h = 0;
    return `${String(h).padStart(2, "0")}:${m[2] ?? "00"}`;
  };
  const days = lines.map((l) => {
    const [d, ...rest] = l.split(":");
    const v = rest.join(":").trim().replace(/ | /g, " ");
    const val = /closed/i.test(v) ? "closed" : /open 24 hours/i.test(v) ? "24 hours" : v.split(",").map((span) => {
      const [a, b] = span.split(/[–-]/);
      if (!b) return span.trim();
      const ampm = /(AM|PM)/i.exec(b)?.[1] ?? "";
      return `${to24(/(AM|PM)/i.test(a) ? a : a + " " + ampm)}–${to24(b)}`;
    }).join(", ");
    return { d: d.slice(0, 3), val };
  });
  const groups: { from: string; to: string; val: string }[] = [];
  for (const x of days) {
    const g = groups[groups.length - 1];
    if (g && g.val === x.val) g.to = x.d;
    else groups.push({ from: x.d, to: x.d, val: x.val });
  }
  return groups.map((g) => `${g.from === g.to ? g.from : `${g.from}–${g.to}`} ${g.val}`).join(", ");
}

interface GPlace {
  id: string;
  displayName?: { text: string };
  formattedAddress?: string;
  addressComponents?: { longText: string; types?: string[] }[];
  location?: { latitude: number; longitude: number };
  primaryTypeDisplayName?: { text: string };
  primaryType?: string;
  priceLevel?: string;
  rating?: number;
  userRatingCount?: number;
  regularOpeningHours?: { weekdayDescriptions?: string[] };
  nationalPhoneNumber?: string;
  websiteUri?: string;
  servesBeer?: boolean;
  servesWine?: boolean;
  editorialSummary?: { text: string };
}

export async function POST(req: Request) {
  const key = process.env.GOOGLE_MAPS_API_KEY;
  if (!key) return Response.json({ error: "no-key" }, { status: 501 });
  const { query } = (await req.json()) as { query: string };
  if (!query?.trim()) return Response.json({ candidates: [] });
  const res = await fetch("https://places.googleapis.com/v1/places:searchText", {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": key, "x-goog-fieldmask": FIELDS },
    body: JSON.stringify({ textQuery: query.trim().slice(0, 120), pageSize: 5, regionCode: "MY", languageCode: "en" }),
  });
  if (!res.ok) return Response.json({ error: `Google ${res.status}` }, { status: 502 });
  const places = ((await res.json()) as { places?: GPlace[] }).places ?? [];
  const comp = (p: GPlace, ...types: string[]) => p.addressComponents?.find((c) => types.some((t) => c.types?.includes(t)))?.longText ?? "";
  const candidates: Candidate[] = places.filter((p) => p.location).map((p) => {
    const st = comp(p, "administrative_area_level_1");
    return {
      placeId: p.id,
      name: p.displayName?.text ?? "",
      address: p.formattedAddress ?? "",
      state: STATES[st] ?? (/kuala lumpur/i.test(st) ? "W.P. Kuala Lumpur" : /putrajaya/i.test(st) ? "W.P. Putrajaya" : /labuan/i.test(st) ? "W.P. Labuan" : st),
      district: comp(p, "sublocality_level_1", "sublocality", "locality", "administrative_area_level_2"),
      lat: p.location!.latitude,
      lon: p.location!.longitude,
      type: p.primaryTypeDisplayName?.text ?? (p.primaryType ?? "").replace(/_/g, " "),
      priceLevel: p.priceLevel ? PRICE[p.priceLevel] ?? null : null,
      rating: p.rating ?? null,
      reviews: p.userRatingCount ?? null,
      hours: compactHours(p.regularOpeningHours?.weekdayDescriptions),
      phone: p.nationalPhoneNumber ?? null,
      website: p.websiteUri ?? null,
      servesAlcohol: p.servesBeer || p.servesWine ? true : p.servesBeer === false && p.servesWine === false ? false : null,
      summary: p.editorialSummary?.text ?? null,
    };
  });
  return Response.json({ candidates });
}
