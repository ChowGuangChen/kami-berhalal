import type { StepDef } from "@/components/ModuleShell";

export const COST_BASE = "/cost";
export const COST_OWNER = "teammate";

export const COST_STEPS: StepDef[] = [
  { slug: "understand", title: "Understand the business", summary: "Upload the menu, ingredient labels, supplier invoices, kitchen photos and staff info." },
  { slug: "gaps", title: "Compliance gap analysis", summary: "Check the business against JAKIM requirements and list what is missing." },
  { slug: "options", title: "Alternative fixes", summary: "Several ways to close each gap, with estimated cost and time." },
  { slug: "optimise", title: "Cost optimisation", summary: "The lowest-cost combination of fixes that meets every requirement." },
  { slug: "roadmap", title: "Execution roadmap", summary: "A prioritised action plan, budget breakdown and documents to prepare." },
];
