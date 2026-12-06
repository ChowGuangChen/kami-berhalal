// A respondent submits an answer. The server measures distance from the shop, runs the fraud rules,
// asks Gemini for a second opinion, and stores the answer with a trust score and a recommendation.
import { load, newId, sha, update } from "@/modules/viability/survey/store";
import { decide, geminiCheck, ruleFlags } from "@/modules/viability/survey/checks";
import { cleanAnswers, distanceM, normalisePhone, type Answers, type Geo, type SurveyResponse } from "@/modules/viability/survey/types";

const SALT = process.env.SURVEY_SALT || "halalpath-demo";

export async function POST(req: Request, ctx: RouteContext<"/api/surveys/[id]/responses">) {
  const { id } = await ctx.params;
  const doc = await load(id);
  if (!doc) return Response.json({ error: "Survey not found" }, { status: 404 });
  if (!doc.survey.open) return Response.json({ error: "This survey is closed" }, { status: 410 });

  const b = (await req.json()) as { answers: Answers; phone: string; geo: Geo | null; startedAt: number; sentAt?: number; deviceId: string };
  const phone = normalisePhone(b.phone ?? "");
  if (!phone) return Response.json({ error: "Please enter a Malaysian mobile number, e.g. 012-345 6789" }, { status: 400 });
  const a = b.answers;
  if (!a || !["muslim", "not-muslim", "skip"].includes(a.religion)) return Response.json({ error: "Please answer every question" }, { status: 400 });

  const geo = b.geo && Number.isFinite(b.geo.lat) && Number.isFinite(b.geo.lon) ? { lat: b.geo.lat, lon: b.geo.lon, accuracyM: Math.round(Number.isFinite(b.geo.accuracyM) ? b.geo.accuracyM : 9999) } : null;
  const dist = geo ? distanceM(geo.lat, geo.lon, doc.survey.lat, doc.survey.lon) : null;
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "local";
  const draft = {
    id: newId(),
    surveyId: id,
    answers: cleanAnswers(a ?? {}),
    phone,
    geo,
    distanceM: dist,
    locationVerified: !!geo && dist != null && dist <= doc.survey.radiusM && geo.accuracyM <= 1500,
    // Time taken by the phone's own clock (only trusted if that clock roughly matches ours).
    seconds: Math.max(0, Math.round(((Math.abs(Number(b.sentAt) - Date.now()) < 5 * 60000 ? Number(b.sentAt) : Date.now()) - Number(b.startedAt || Date.now())) / 1000)),
    ipHash: sha(SALT + ip).slice(0, 16),
    deviceId: String(b.deviceId || "").slice(0, 40) || newId(),
    submittedAt: new Date().toISOString(),
  };

  const flags = ruleFlags(draft, doc.survey, doc.responses);
  const gemini = await geminiCheck(draft, doc.survey, flags);
  const { trust, verdict } = decide(flags, gemini, draft.locationVerified);
  const resp: SurveyResponse = { ...draft, flags, gemini, trust, verdict, status: "pending" };

  // Re-check duplicates inside the lock, in case two answers from one phone arrived together.
  const saved = await update(id, (d) => {
    const again = ruleFlags(draft, d.survey, d.responses);
    if (again.some((f) => f.code === "dup-phone" || f.code === "dup-device") && !flags.some((f) => f.code === "dup-phone" || f.code === "dup-device")) {
      resp.flags = again;
      Object.assign(resp, decide(again, gemini, draft.locationVerified));
    }
    d.responses.push(resp);
    return true;
  });
  if (!saved) return Response.json({ error: "Survey not found" }, { status: 404 });
  // The respondent only learns that the answer was received and will be checked.
  return Response.json({ ok: true, rewardRM: doc.survey.rewardRM, locationVerified: draft.locationVerified });
}
