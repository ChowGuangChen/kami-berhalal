// GET: the public survey (for the phone page), or with ?token= the owner's view with every answer.
// PATCH (owner): open or close the survey.
import { load, ownerOk, update } from "@/modules/viability/survey/store";
import type { OwnerResponse } from "@/modules/viability/survey/types";

export async function GET(req: Request, ctx: RouteContext<"/api/surveys/[id]">) {
  const { id } = await ctx.params;
  const doc = await load(id);
  if (!doc) return Response.json({ error: "Survey not found" }, { status: 404 });
  const token = new URL(req.url).searchParams.get("token");
  const { survey } = doc;
  if (!ownerOk(doc, token)) {
    return Response.json({ survey: { id: survey.id, shopName: survey.shopName, areaLabel: survey.areaLabel, rewardRM: survey.rewardRM, open: survey.open && doc.responses.length < survey.target * 1.5 } });
  }
  const responses: OwnerResponse[] = doc.responses.map((r) => {
    const out: Partial<typeof r> = { ...r };
    delete out.ipHash;
    delete out.deviceId;
    return out as OwnerResponse;
  });
  return Response.json({ survey, responses });
}

export async function PATCH(req: Request, ctx: RouteContext<"/api/surveys/[id]">) {
  const { id } = await ctx.params;
  const token = new URL(req.url).searchParams.get("token");
  const { open } = (await req.json()) as { open?: boolean };
  const out = await update(id, (doc) => {
    if (!ownerOk(doc, token)) return "forbidden" as const;
    if (typeof open === "boolean") doc.survey.open = open;
    return doc.survey;
  });
  if (!out) return Response.json({ error: "Survey not found" }, { status: 404 });
  if (out === "forbidden") return Response.json({ error: "Not allowed" }, { status: 403 });
  return Response.json({ survey: out });
}
