"use client";

// Module B UI. OWNER: chow. One component per phase; split into separate files as they grow.

import Link from "next/link";
import { Fragment, useEffect, useState } from "react";
import { useStore } from "@/lib/store";
import { rm } from "@/lib/finance";
import type { Range, ViabilityInputs, ViabilityResult } from "@/lib/types";
import { defaultCertOptions, estimateCertification, SOURCES, type CertOptions } from "../certification";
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

const fmtRange = (x: Range | undefined, suffix = "") =>
  !x ? "–" : Math.round(x.low) === Math.round(x.high) ? `${rm(x.likely)}${suffix}` : `${rm(x.low)} – ${rm(x.high)}${suffix}`;

function Certification() {
  const { profile, cost, switchingCost, ready } = useStore();
  const { draft, patch } = useViabilityDraft();
  const [overrides, setOverrides] = useState<Partial<CertOptions>>({});
  const opt: CertOptions = { ...defaultCertOptions(profile), ...overrides };
  const facts = deriveFacts(profile, inputsFor(profile, draft.inputs ?? null));
  const c = estimateCertification(profile, facts, switchingCost(), opt);
  const key = JSON.stringify(c);
  const savedKey = JSON.stringify(draft.certification);
  useEffect(() => {
    if (ready && key !== savedKey) patch({ certification: JSON.parse(key) });
  }, [ready, key, savedKey, patch]);
  const pick = (k: keyof CertOptions, v: number) => setOverrides({ ...overrides, [k]: v });
  const t = c.timeWeeksRange!;
  const sw = switchingCost();

  return (
    <>
      <div className="hero">
        <p className="eyebrow">One-off cost to get certified</p>
        <div className="big">{rm(c.upfrontRM!.likely)}</div>
        <p className="muted">Between {fmtRange(c.upfrontRM)}, including {rm(c.switchingCostRM)} of kitchen and menu fixes{!cost ? " (placeholder until Cost to go halal is run)" : ""}.</p>
      </div>
      <div className="tiles">
        <div className="tile"><span className="k">Extra running cost</span><span className="v">{rm(c.monthlyRM!.likely)}/mo</span><span className="s">{fmtRange(c.monthlyRM, "/mo")}</span></div>
        <div className="tile"><span className="k">Time to certificate</span><span className="v">{Math.round(t.likely)} weeks</span><span className="s">{Math.round(t.low)} to {Math.round(t.high)} weeks</span></div>
        <div className="tile"><span className="k">Sales at risk while you wait</span><span className="v">{rm(facts.revenueAtRiskRM)}/mo</span><span className="s">dropped dishes and regulars who leave</span></div>
      </div>

      <div className="fold">
        <details>
          <summary>Your situation <span className="muted">{opt.shiftsPerDay} shift{opt.shiftsPerDay > 1 ? "s" : ""} · {rm(opt.supervisorAllowanceRM)} supervisor · {opt.supplierPremiumPct}% ingredients</span></summary>
          <div className="body numbers">
            <label>Shifts a day <small>guessed from your hours</small>
              <select className="chip" value={opt.shiftsPerDay} onChange={(e) => pick("shiftsPerDay", Number(e.target.value))}>{[1, 2, 3].map((n) => <option key={n} value={n}>{n}</option>)}</select>
            </label>
            <label>Halal supervisor allowance
              <select className="chip" value={opt.supervisorAllowanceRM} onChange={(e) => pick("supervisorAllowanceRM", Number(e.target.value))}>{withCur([0, 100, 200, 300, 500, 800], opt.supervisorAllowanceRM).map((n) => <option key={n} value={n}>RM {n}/mo</option>)}</select>
            </label>
            <label>Halal ingredients cost more by
              <select className="chip" value={opt.supplierPremiumPct} onChange={(e) => pick("supplierPremiumPct", Number(e.target.value))}>{withCur([0, 3, 5, 8, 10, 15, 20], opt.supplierPremiumPct).map((n) => <option key={n} value={n}>{n}%</option>)}</select>
            </label>
          </div>
        </details>
        <details>
          <summary>Where the money goes <span className="muted">{c.lines!.length} items</span></summary>
          <div className="body table-wrap">
            <table>
              <thead><tr><th>Item</th><th className="num">Likely</th><th className="num">Range</th></tr></thead>
              <tbody>
                {(["one-off", "monthly"] as const).map((kind) => (
                  <Fragment key={kind}>
                    <tr><th colSpan={3}>{kind === "one-off" ? "Once" : "Every month after"}</th></tr>
                    {c.lines!.filter((l) => l.kind === kind).map((l) => (
                      <tr key={l.label} title={l.basis}>
                        <td>{l.label}<br /><span className="muted small">{l.basis}{l.sourceUrl && <> <a href={l.sourceUrl} target="_blank" rel="noreferrer">Source</a></>}</span></td>
                        <td className="num">{rm(l.amountRM.likely)}</td>
                        <td className="num muted">{fmtRange(l.amountRM)}</td>
                      </tr>
                    ))}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        </details>
        <details>
          <summary>Timeline <span className="muted">about {Math.round(t.likely)} weeks</span></summary>
          <ol className="body">
            <li>Make the kitchen and menu fixes: about {sw.totalTimeWeeks} weeks{sw.isStub ? " (placeholder)" : ""}.</li>
            <li>Take pork, lard and alcohol off the menu and apply on MYeHALAL.</li>
            <li>JAKIM checks documents and audits the kitchen: 3 weeks at best, about 6 typically, up to 10 if something must be fixed.</li>
            <li>Certificate issued, valid 2 years. New customers start coming from here.</li>
          </ol>
        </details>
        <details>
          <summary>Sources</summary>
          <p className="body muted small">
            <a href={SOURCES.fees} target="_blank" rel="noreferrer">MISHU guide to JAKIM fees</a>, <a href={SOURCES.feesNews} target="_blank" rel="noreferrer">Malay Mail (Sept 2024)</a>,{" "}
            <a href={SOURCES.fifteenDays} target="_blank" rel="noreferrer">The Star (Oct 2024)</a>, <a href={SOURCES.minWage} target="_blank" rel="noreferrer">The Star on the RM 1,700 minimum wage</a>. Check the Halal Malaysia portal before applying.
          </p>
        </details>
      </div>
    </>
  );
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
  certification: Certification,
  uplift: Uplift,
  survey: Survey,
  verdict: Verdict,
};
