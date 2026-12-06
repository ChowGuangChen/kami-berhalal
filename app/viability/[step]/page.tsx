import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { VIABILITY_STEPS } from "@/modules/viability/steps";
import { ViabilityStepPage } from "@/modules/viability/components/ViabilityStepPage";

export function generateStaticParams() {
  return VIABILITY_STEPS.map((s) => ({ step: s.slug }));
}

// Reading `params` happens inside <Suspense> so navigation between steps stays instant.
export default function Page({ params }: PageProps<"/viability/[step]">) {
  return (
    <Suspense fallback={<p className="muted">Loading…</p>}>
      <Step params={params} />
    </Suspense>
  );
}

async function Step({ params }: { params: PageProps<"/viability/[step]">["params"] }) {
  const { step } = await params;
  if (step === "business" || step === "certification") redirect("/viability/uplift"); // old links: business details live on the profile, costs on Cost to go halal
  if (!VIABILITY_STEPS.some((s) => s.slug === step)) notFound();
  return <ViabilityStepPage step={step} />;
}
