import { notFound } from "next/navigation";
import { COST_STEPS } from "@/modules/cost/steps";
import { CostStepPage } from "@/modules/cost/components/CostStepPage";

export function generateStaticParams() {
  return COST_STEPS.map((s) => ({ step: s.slug }));
}

export default async function Page({ params }: PageProps<"/cost/[step]">) {
  const { step } = await params;
  if (!COST_STEPS.some((s) => s.slug === step)) notFound();
  return <CostStepPage step={step} />;
}
