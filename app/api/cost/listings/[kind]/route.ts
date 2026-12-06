// Public price listings (UHT milk, food handler courses). Ported from the teammate's /api/listings/:kind.

import { connection } from "next/server";
import { lookupListings } from "@/modules/cost/server/listings";

export async function GET(_req: Request, ctx: RouteContext<"/api/cost/listings/[kind]">) {
  await connection();
  const { kind } = await ctx.params;
  if (kind !== "milk" && kind !== "food-handler") return Response.json({ error: "No listing category is available." }, { status: 404 });
  return Response.json(await lookupListings(kind), { headers: { "Cache-Control": "no-store" } });
}
