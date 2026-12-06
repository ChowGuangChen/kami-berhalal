// Create a real survey. Returns the survey and a secret owner token (kept in the owner's browser).
import { createSurvey } from "@/modules/viability/survey/store";

export async function POST(req: Request) {
  let b: Record<string, unknown>;
  try { b = (await req.json()) as Record<string, unknown>; } catch { return Response.json({ error: "The request could not be read." }, { status: 400 }); }
  const num = (v: unknown, d: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Number.isFinite(Number(v)) ? Number(v) : d));
  if (typeof b.lat !== "number" || typeof b.lon !== "number") return Response.json({ error: "Shop location is required." }, { status: 400 });
  let created: Awaited<ReturnType<typeof createSurvey>>;
  try {
    created = await createSurvey({
    shopName: String(b.shopName || "This shop").slice(0, 80),
    areaLabel: String(b.areaLabel || "").slice(0, 120),
    lat: b.lat,
    lon: b.lon,
    radiusM: num(b.radiusM, 2000, 300, 10000),
    rewardRM: num(b.rewardRM, 3, 0, 50),
    target: num(b.target, 100, 5, 2000),
    minSeconds: num(b.minSeconds, 60, 10, 600),
    });
  } catch (e) {
    console.error("[surveys] could not save the survey:", e);
    return Response.json({ error: "Couldn't save the survey on this computer (the .survey-data folder isn't writable). Check the terminal running the app." }, { status: 500 });
  }
  return Response.json(created);
}
