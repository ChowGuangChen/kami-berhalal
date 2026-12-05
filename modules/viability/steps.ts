import type { StepDef } from "@/components/ModuleShell";

export const VIABILITY_BASE = "/viability";
export const VIABILITY_OWNER = "chow";

export const VIABILITY_STEPS: StepDef[] = [
  { slug: "business", title: "Business details", summary: "Check the details this estimate uses. Edit them in the business profile." },
  { slug: "certification", title: "Certification cost and time", summary: "What it costs and how long it takes to get certified, including the switching cost." },
  { slug: "uplift", title: "Expected sales uplift", summary: "Extra customers and revenue from the local Muslim population and nearby halal competitors." },
  { slug: "survey", title: "Market survey", summary: "Pay local people a small amount to answer a short survey, then refine the estimate." },
  { slug: "verdict", title: "Is it worth it?", summary: "Cost vs expected return: payback period and first-year ROI." },
];
