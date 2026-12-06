// Owner decision on one answer: approve, reject or mark as paid.
import { ownerOk, update } from "@/modules/viability/survey/store";

export async function PATCH(req: Request, ctx: RouteContext<"/api/surveys/[id]/responses/[rid]">) {
  const { id, rid } = await ctx.params;
  const token = new URL(req.url).searchParams.get("token");
  const { status } = (await req.json()) as { status: "pending" | "approved" | "rejected" | "paid" };
  if (!["pending", "approved", "rejected", "paid"].includes(status)) return Response.json({ error: "Bad status" }, { status: 400 });
  const out = await update(id, (doc) => {
    if (!ownerOk(doc, token)) return "forbidden" as const;
    const r = doc.responses.find((x) => x.id === rid);
    if (!r) return "missing" as const;
    r.status = status;
    if (status === "paid") r.paidAt = new Date().toISOString();
    return "ok" as const;
  });
  if (!out || out === "missing") return Response.json({ error: "Not found" }, { status: 404 });
  if (out === "forbidden") return Response.json({ error: "Not allowed" }, { status: 403 });
  return Response.json({ ok: true });
}
