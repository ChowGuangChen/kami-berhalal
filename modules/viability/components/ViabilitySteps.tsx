"use client";

// Module B UI. OWNER: chow. One component per phase; split into separate files as they grow.

import Link from "next/link";
import { useState } from "react";
import Todo from "@/components/Todo";
import { useStore } from "@/lib/store";
import { rm, roi } from "@/lib/finance";
import type { ViabilityResult } from "@/lib/types";
import { adjustWithSurvey, estimateCertification, estimateUplift, runMockSurvey, type LocationInputs } from "../logic";

function useViabilityDraft() {
  const { viability, saveViability } = useStore();
  const draft: ViabilityResult = viability ?? { certification: null, uplift: null, survey: null, updatedAt: "" };
  const patch = (p: Partial<ViabilityResult>) => saveViability({ ...draft, ...p, updatedAt: new Date().toISOString() });
  return { draft, patch };
}

function Business() {
  const { profile } = useStore();
  const rows: [string, string][] = [
    ["Name", profile.name || "–"],
    ["Type", profile.type],
    ["Location", [profile.district, profile.state].filter(Boolean).join(", ") || "–"],
    ["Opening hours", profile.openingHours || "–"],
    ["Seats", profile.seats?.toString() ?? "–"],
    ["Monthly revenue", rm(profile.monthlyRevenueRM)],
    ["Monthly expenses", rm(profile.monthlyExpensesRM)],
  ];
  return (
    <>
      <table className="out"><tbody>{rows.map(([k, v]) => <tr key={k}><th>{k}</th><td>{v}</td></tr>)}</tbody></table>
      <p><Link href="/profile">Edit the business profile</Link></p>
      <Todo>Decide which extra fields the viability estimate needs and add them to <code>BusinessProfile</code> in <code>lib/types.ts</code> (tell your teammate).</Todo>
    </>
  );
}

function Certification() {
  const { profile, cost, switchingCost } = useStore();
  const { draft, patch } = useViabilityDraft();
  const c = draft.certification;
  return (
    <>
      <button className="btn" onClick={() => patch({ certification: estimateCertification(profile, switchingCost()) })}>
        Estimate certification cost
      </button>
      {!cost && <p className="muted">Using a placeholder switching cost until “Cost to go halal” is run.</p>}
      {c && (
        <div className="grid out">
          <div className="card"><h3>Switching cost</h3><div className="stat">{rm(c.switchingCostRM)}</div><p className="muted">From “Cost to go halal”</p></div>
          <div className="card"><h3>Application fees</h3><div className="stat">{rm(c.applicationFeeRM)}</div></div>
          <div className="card"><h3>Extra running cost</h3><div className="stat">{rm(c.extraMonthlyOpsRM)}/mo</div></div>
          <div className="card"><h3>Time to certificate</h3><div className="stat">{c.timeWeeks} weeks</div></div>
        </div>
      )}
      <Todo>Real fee schedule and processing times. See <code>estimateCertification()</code>.</Todo>
    </>
  );
}

function Uplift() {
  const { profile } = useStore();
  const { draft, patch } = useViabilityDraft();
  const [loc, setLoc] = useState<LocationInputs>({ muslimPopulationShare: 0.6, nearbyHalalCompetitors: 5, footTrafficPerDay: 800 });
  const u = draft.uplift;
  const num = (k: keyof LocationInputs) => (e: React.ChangeEvent<HTMLInputElement>) => setLoc({ ...loc, [k]: Number(e.target.value) });
  return (
    <>
      <div className="two">
        <label>Muslim share of local population <small>0 to 1 (placeholder, later from census data)</small>
          <input type="number" step="0.05" min="0" max="1" value={loc.muslimPopulationShare} onChange={num("muslimPopulationShare")} />
        </label>
        <label>Halal restaurants nearby <small>within about 1 km</small>
          <input type="number" min="0" value={loc.nearbyHalalCompetitors} onChange={num("nearbyHalalCompetitors")} />
        </label>
        <label>People passing per day <small>rough guess</small>
          <input type="number" min="0" value={loc.footTrafficPerDay} onChange={num("footTrafficPerDay")} />
        </label>
      </div>
      <div className="row"><button className="btn" onClick={() => patch({ uplift: estimateUplift(profile, loc) })}>Estimate uplift</button></div>
      {u && (
        <div className="grid out">
          <div className="card"><h3>Extra customers</h3><div className="stat">{u.extraMonthlyCustomers}/mo</div></div>
          <div className="card"><h3>Extra revenue</h3><div className="stat">{rm(u.extraMonthlyRevenueRM)}/mo</div></div>
          <div className="card"><h3>Confidence</h3><div className="stat">{u.confidence}</div></div>
        </div>
      )}
      <Todo>Pull district demographics and competitor counts automatically, and add an AI explanation. See <code>estimateUplift()</code>.</Todo>
    </>
  );
}

function Survey() {
  const { draft, patch } = useViabilityDraft();
  const [n, setN] = useState(100);
  const [pay, setPay] = useState(2);
  const [busy, setBusy] = useState(false);
  const s = draft.survey;
  return (
    <>
      <div className="two">
        <label>Responses wanted<input type="number" min="10" value={n} onChange={(e) => setN(Number(e.target.value))} /></label>
        <label>Pay per response (RM)<input type="number" min="0" step="0.5" value={pay} onChange={(e) => setPay(Number(e.target.value))} /></label>
      </div>
      <p className="muted">Survey cost: {rm(n * pay)}</p>
      <button className="btn" disabled={busy} onClick={async () => { setBusy(true); patch({ survey: await runMockSurvey(n, pay) }); setBusy(false); }}>
        {busy ? "Collecting…" : "Run survey (mock)"}
      </button>
      {s && (
        <div className="grid out">
          <div className="card"><h3>Responses</h3><div className="stat">{s.responses}</div></div>
          <div className="card"><h3>Would visit if halal</h3><div className="stat">{Math.round(s.wouldVisitShare * 100)}%</div></div>
          <div className="card"><h3>Average spend</h3><div className="stat">{rm(s.avgSpendRM)}</div></div>
        </div>
      )}
      <Todo>Survey questions, where respondents come from, and payouts. Mock answers for the demo. See <code>runMockSurvey()</code>.</Todo>
    </>
  );
}

function Verdict() {
  const { draft } = useViabilityDraft();
  const [margin, setMargin] = useState(0.3);
  const c = draft.certification;
  const u = draft.uplift && adjustWithSurvey(draft.uplift, draft.survey);
  if (!c || !u) return <p className="muted">Run “Certification cost and time” and “Expected sales uplift” first.</p>;
  const upfront = c.switchingCostRM + c.applicationFeeRM + (draft.survey?.costPaidRM ?? 0);
  const r = roi(upfront, u.extraMonthlyRevenueRM, margin, c.extraMonthlyOpsRM);
  const worth = r.paybackMonths != null && r.paybackMonths <= 18;
  return (
    <>
      <label style={{ maxWidth: 260 }}>Profit margin on extra sales <small>0 to 1</small>
        <input type="number" step="0.05" min="0" max="1" value={margin} onChange={(e) => setMargin(Number(e.target.value))} />
      </label>
      <h2>{worth ? "Likely worth it" : "Probably not worth it yet"}</h2>
      <div className="grid">
        <div className="card"><h3>Upfront cost</h3><div className="stat">{rm(r.upfrontCostRM)}</div><p className="muted">Switching + fees + survey</p></div>
        <div className="card"><h3>Extra profit</h3><div className="stat">{rm(r.extraMonthlyProfitRM)}/mo</div></div>
        <div className="card"><h3>Payback</h3><div className="stat">{r.paybackMonths == null ? "Never" : `${r.paybackMonths.toFixed(1)} months`}</div></div>
        <div className="card"><h3>First-year ROI</h3><div className="stat">{r.firstYearRoi == null ? "–" : `${Math.round(r.firstYearRoi * 100)}%`}</div></div>
      </div>
      <Todo>Decide the “worth it” rule (18-month payback is a placeholder), and add an AI-written explanation via <code>lib/ai.ts</code>.</Todo>
    </>
  );
}

export const VIABILITY_STEP_COMPONENTS: Record<string, () => React.JSX.Element> = {
  business: Business,
  certification: Certification,
  uplift: Uplift,
  survey: Survey,
  verdict: Verdict,
};
