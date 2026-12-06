"use client";

import { useEffect, useMemo } from "react";
import ModuleShell from "@/components/ModuleShell";
import { useStore } from "@/lib/store";
import { COST_BASE, COST_OWNER, COST_STEPS } from "../steps";
import { budgetFor, planFor, toViability, useCost } from "../state";
import { COST_STEP_COMPONENTS } from "./CostSteps";

export function CostStepPage({ step }: { step: string }) {
  const Step = COST_STEP_COMPONENTS[step];
  return (
    <ModuleShell base={COST_BASE} title="Cost to go halal" owner={COST_OWNER} steps={COST_STEPS} current={step}>
      <SyncToViability />
      <Step />
    </ModuleShell>
  );
}

/** Whenever the plan for your own shop changes, hand its cost and time to "Is it worth it?". */
function SyncToViability() {
  const s = useCost();
  const { profile, saveCost, ready } = useStore();
  const budget = budgetFor(s, profile);
  const plan = useMemo(() => planFor(s, budget), [s, budget]);
  const result = useMemo(
    () => (plan && plan.target && !plan.unresolved.length && !s.sample && s.result.actions.length ? toViability(s.result.findings, s.result.actions, plan) : null),
    [plan, s.sample, s.result],
  );
  const key = result ? `${result.totalSwitchingCostRM}|${result.totalTimeWeeks}|${result.chosenOptionIds.join(",")}` : "";
  useEffect(() => {
    if (ready && result) saveCost(result);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, key]);
  return null;
}
