import type { StepDef } from "@/components/ModuleShell";

export const VIABILITY_BASE = "/viability";
export const VIABILITY_OWNER = "chow";

export const VIABILITY_STEPS: StepDef[] = [
  { slug: "certification", title: "Cost and time", summary: "What certification costs, and how long until you have it." },
  { slug: "uplift", title: "Extra sales", summary: "How many new customers going halal could bring, from the shops and people around you." },
  { slug: "survey", title: "Ask locals", summary: "Optional. Pay people nearby a little to answer a short survey and sharpen the estimate." },
  { slug: "verdict", title: "Worth it?", summary: "Cost against return: payback time and the option that pays best." },
];
