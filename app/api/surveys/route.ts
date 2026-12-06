// Create a real survey. Returns the survey and a secret owner token (kept in the owner's browser).
import { createSurvey } from "@/modules/viability/survey/store";

export async function POST(req: Request) {
  const b = (await req.json()) as Record<string, unknown>;
  const num = (v: unknown, d: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Number.isFinite(Number(v)) ? Number(v) : d));
  if (typeof b.lat !== "number" || typeof b.lon !== "number") return Response.json({ error: "Shop location is required" }, { status: 400 });
  const { survey, token } = await createSurvey({
    shopName: String(b.shopName || "This shop").slice(0, 80),
    areaLabel: String(b.areaLabel || "").slice(0, 120),
    lat: b.lat,
    lon: b.lon,
    radiusM: num(b.radiusM, 2000, 300, 10000),
    rewardRM: num(b.rewardRM, 3, 0, 50),
    target: num(b.target, 100, 5, 2000),
    minSeconds: num(b.minSeconds, 60, 10, 600),
  });
  return Response.json({ survey, token });
}
