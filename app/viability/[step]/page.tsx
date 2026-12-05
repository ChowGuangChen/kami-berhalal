import { notFound } from "next/navigation";
import { VIABILITY_STEPS } from "@/modules/viability/steps";
import { ViabilityStepPage } from "@/modules/viability/components/ViabilityStepPage";

export function generateStaticParams() {
  return VIABILITY_STEPS.map((s) => ({ step: s.slug }));
}

export default async function Page({ params }: PageProps<"/viability/[step]">) {
  const { step } = await params;
  if (!VIABILITY_STEPS.some((s) => s.slug === step)) notFound();
  return <ViabilityStepPage step={step} />;
}
