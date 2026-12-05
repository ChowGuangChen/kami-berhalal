import { redirect } from "next/navigation";
import { COST_STEPS } from "@/modules/cost/steps";

export default function Page() {
  redirect(`/cost/${COST_STEPS[0].slug}`);
}
