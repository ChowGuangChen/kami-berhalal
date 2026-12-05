"use client";

import ModuleShell from "@/components/ModuleShell";
import { COST_BASE, COST_OWNER, COST_STEPS } from "../steps";
import { COST_STEP_COMPONENTS } from "./CostSteps";

export function CostStepPage({ step }: { step: string }) {
  const Step = COST_STEP_COMPONENTS[step];
  return (
    <ModuleShell base={COST_BASE} title="Cost to go halal" owner={COST_OWNER} steps={COST_STEPS} current={step}>
      <Step />
    </ModuleShell>
  );
}
