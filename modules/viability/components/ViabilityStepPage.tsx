"use client";

import ModuleShell from "@/components/ModuleShell";
import { VIABILITY_BASE, VIABILITY_OWNER, VIABILITY_STEPS } from "../steps";
import { CertificationSync, NumbersUsed, VIABILITY_STEP_COMPONENTS } from "./ViabilitySteps";

export function ViabilityStepPage({ step }: { step: string }) {
  const Step = VIABILITY_STEP_COMPONENTS[step];
  return (
    <ModuleShell base={VIABILITY_BASE} title="Is it worth it?" owner={VIABILITY_OWNER} steps={VIABILITY_STEPS} current={step} top={<NumbersUsed />}>
      <CertificationSync />
      <Step />
    </ModuleShell>
  );
}
