import type { StepDef } from "@/components/ModuleShell";

// Module A: cost to go halal. Built by the teammate (Kami Ber-Halal), merged into this app.
export const COST_BASE = "/cost";
export const COST_OWNER = "teammate";

export const COST_STEPS: StepDef[] = [
  { slug: "papers", title: "Your papers", summary: "Optional. Add your licences, menu, supplier invoices or kitchen photos and Gemini reads them for you." },
  { slug: "details", title: "Check details", summary: "What we know about your shop, from Your shop and any papers. Fix anything wrong, then confirm." },
  { slug: "gaps", title: "What's missing", summary: "Your shop checked against the official JAKIM requirements, with ways to fix each gap." },
  { slug: "budget", title: "Cheapest plan", summary: "The lowest-cost set of fixes that fits what you can spend." },
  { slug: "plan", title: "Action plan", summary: "Your fixes in order, phase by phase. Tick them off as you go." },
];
