"use client";

// Module B UI. OWNER: chow. One component per phase; split into separate files as they grow.

import Link from "next/link";
import { useEffect } from "react";
import { useStore } from "@/lib/store";
import type { ViabilityInputs, ViabilityResult } from "@/lib/types";
import { defaultCertOptions, estimateCertification } from "../certification";
import { defaultInputs, deriveFacts, inputsFor } from "../business";
import { UpliftStep } from "./UpliftStep";
import { SurveyStep } from "./SurveyStep";
import { VerdictStep } from "./VerdictStep";

function useViabilityDraft() {
  const { viability, saveViability } = useStore();
  const draft: ViabilityResult = viability ?? { inputs: null, certification: null, uplift: null, survey: null, updatedAt: "" };
  const patch = (p: Partial<ViabilityResult>) => saveViability({ ...draft, ...p, updatedAt: new Date().toISOString() });
  return { draft, patch };
}

type Opt = [string, number | boolean];
const pctOpts = (xs: number[]): Opt[] => xs.map((x) => [`${x}%`, x / 100]);
const CHOICES: { key: keyof ViabilityInputs; label: string; opts: (cur: unknown) => Opt[] }[] = [
  { key: "customersPerDay", label: "Customers a day", opts: (c) => withCur([20, 40, 60, 80, 100, 125, 150, 200, 300, 500], c).map((x) => [`${x} a day`, x]) },
  { key: "avgSpendRM", label: "Average bill", opts: (c) => withCur([8, 10, 12, 15, 18, 20, 25, 30, 40, 60, 80, 110], c).map((x) => [`RM ${x}`, x]) },
  { key: "daysOpenPerWeek", label: "Days open a week", opts: (c) => withCur([5, 6, 7], c).map((x) => [`${x} days`, x]) },
  { key: "grossMarginShare", label: "Kept from each RM after food cost", opts: () => pctOpts([50, 55, 60, 65, 70, 75]) },
  { key: "muslimCustomerShareNow", label: "Muslim customers today", opts: () => pctOpts([0, 5, 10, 20, 30, 50]) },
  { key: "servesPork", label: "Pork or lard on the menu", opts: () => [["Yes", true], ["No", false]] },
  { key: "servesAlcohol", label: "Alcohol or cooking wine", opts: () => [["Yes", true], ["No", false]] },
  { key: "nonHalalRevenueShare", label: "Sales from those dishes", opts: (c) => pctOpts(withCur([0, 5, 10, 15, 20, 30, 40, 50], c == null ? c : Math.round((c as number) * 100))) },
  { key: "loyalCustomerLossShare", label: "Regulars who might leave", opts: () => pctOpts([0, 2, 5, 10, 15, 20, 30]) },
  { key: "substitutionShare", label: "Would order another dish instead", opts: () => pctOpts([50, 60, 70, 80, 90]) },
];
function withCur(xs: number[], cur: unknown): number[] {
  return typeof cur === "number" && !xs.includes(cur) ? [...xs, cur].sort((a, b) => a - b) : xs;
}

/** The numbers every viability step uses: pre-filled from the profile, the owner only confirms or picks. */
export function NumbersUsed() {
  const { profile, ready } = useStore();
  const { draft, patch } = useViabilityDraft();
  if (!ready || !profile.name) return null;
  const { source } = defaultInputs(profile);
  const inp = inputsFor(profile, draft.inputs ?? null);
  const set = (k: keyof ViabilityInputs, v: number | boolean | null) => patch({ inputs: { ...inp, [k]: v } });
  const picked = (k: keyof ViabilityInputs) => draft.inputs?.[k] != null;
  const hidden = (k: keyof ViabilityInputs) => (k === "nonHalalRevenueShare" || k === "substitutionShare") && !inp.servesPork && !inp.servesAlcohol;
  const line = [
    inp.customersPerDay != null ? `${inp.customersPerDay} customers a day` : "customers a day unknown",
    `RM ${inp.avgSpendRM} bill`,
    `${inp.daysOpenPerWeek} days a week`,
    inp.servesPork ? "pork on the menu" : inp.servesAlcohol ? "alcohol on the menu" : "no pork",
  ].join(" · ");
  return (
    <div className="fold">
      <details>
        <summary>Numbers behind this <span className="muted">{line}</span></summary>
        <div className="body">
          <p className="muted small" style={{ margin: "0 0 4px" }}>Filled in from your shop. Dashed boxes are our guesses: change any that look wrong.</p>
          <div className="numbers">
            {CHOICES.filter((c) => !hidden(c.key)).map((c) => {
              const cur = inp[c.key];
              const opts = c.opts(cur);
              const idx = opts.findIndex(([, v]) => v === cur);
              const guess = !picked(c.key) && source[c.key] === "guess";
              return (
                <label key={c.key} className={guess ? "guess" : ""}>
                  {c.label}
                  <select className="chip" value={idx} onChange={(e) => set(c.key, opts[Number(e.target.value)][1])}>
                    {idx === -1 && <option value={-1}>Not known</option>}
                    {opts.map(([l], i) => <option key={l} value={i}>{l}</option>)}
                  </select>
                </label>
              );
            })}
          </div>
          <div className="row">
            <Link className="link" href="/profile">Edit your shop</Link>
            {draft.inputs && <button type="button" className="link" onClick={() => patch({ inputs: null })}>Reset to automatic</button>}
          </div>
        </div>
      </details>
    </div>
  );
}

/** Works out the certification costs in the background (they used to have a step of their own), so the verdict has them. */
export function CertificationSync() {
  const { profile, switchingCost, ready } = useStore();
  const { draft, patch } = useViabilityDraft();
  const facts = deriveFacts(profile, inputsFor(profile, draft.inputs ?? null));
  const c = estimateCertification(profile, facts, switchingCost(), defaultCertOptions(profile));
  const key = JSON.stringify(c);
  const savedKey = JSON.stringify(draft.certification);
  useEffect(() => {
    if (ready && profile.name && key !== savedKey) patch({ certification: JSON.parse(key) });
  }, [ready, profile.name, key, savedKey, patch]);
  return null;
}

function Uplift() {
  const { draft, patch } = useViabilityDraft();
  return <UpliftStep draft={draft} patch={patch} />;
}

function Survey() {
  const { draft, patch } = useViabilityDraft();
  return <SurveyStep draft={draft} patch={patch} />;
}

function Verdict() {
  const { draft } = useViabilityDraft();
  return <VerdictStep draft={draft} />;
}

export const VIABILITY_STEP_COMPONENTS: Record<string, () => React.JSX.Element> = {
  uplift: Uplift,
  survey: Survey,
  verdict: Verdict,
};
