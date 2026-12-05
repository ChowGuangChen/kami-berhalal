import { redirect } from "next/navigation";
import { VIABILITY_STEPS } from "@/modules/viability/steps";

export default function Page() {
  redirect(`/viability/${VIABILITY_STEPS[0].slug}`);
}
