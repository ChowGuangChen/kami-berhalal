"use client";

// Module A UI. OWNER: teammate. One component per step; split into separate files as they grow.

import { useState } from "react";
import Todo from "@/components/Todo";
import { useStore } from "@/lib/store";
import { rm } from "@/lib/finance";
import type { UploadedFile } from "@/lib/types";
import { analyseGaps, buildRoadmap, emptyCostResult, generateOptions, optimise, understandBusiness } from "../logic";

function useCostDraft() {
  const { cost, saveCost } = useStore();
  const draft = cost ?? emptyCostResult();
  const patch = (p: Partial<typeof draft>) => saveCost({ ...draft, ...p, updatedAt: new Date().toISOString() });
  return { draft, patch };
}

function Understand() {
  const { profile } = useStore();
  const [uploads, setUploads] = useState<UploadedFile[]>([]);
  const summary = understandBusiness(profile, uploads);
  return (
    <>
      <label>
        Upload files <small>Menu, ingredient labels, supplier invoices, kitchen photos</small>
        <input
          type="file"
          multiple
          onChange={(e) =>
            setUploads([...(e.target.files ?? [])].map((f, i) => ({ id: String(i), kind: "other", fileName: f.name })))
          }
        />
      </label>
      <p className="muted">
        {summary.menuItems.length} menu items and {summary.staffCount} staff from the profile, {summary.uploadsCount} files
        uploaded.
      </p>
      <Todo>
        Classify each upload and extract ingredients, suppliers and kitchen facts. Files are not stored yet. See{" "}
        <code>understandBusiness()</code> in <code>modules/cost/logic.ts</code>.
      </Todo>
    </>
  );
}

function Gaps() {
  const { profile } = useStore();
  const { draft, patch } = useCostDraft();
  const [busy, setBusy] = useState(false);
  return (
    <>
      <button
        className="btn"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          patch({ gaps: await analyseGaps(profile, []) });
          setBusy(false);
        }}
      >
        {busy ? "Checking…" : "Run gap analysis"}
      </button>
      {draft.gaps.length > 0 && (
        <table className="out">
          <thead>
            <tr><th>Requirement</th><th>Area</th><th>Status</th><th>Evidence</th></tr>
          </thead>
          <tbody>
            {draft.gaps.map((g) => (
              <tr key={g.id}><td>{g.requirement}</td><td>{g.area}</td><td><span className="pill">{g.status}</span></td><td>{g.evidence}</td></tr>
            ))}
          </tbody>
        </table>
      )}
      <Todo>Real JAKIM requirement list and AI cross-check. See <code>analyseGaps()</code>.</Todo>
    </>
  );
}

function Options() {
  const { draft, patch } = useCostDraft();
  return (
    <>
      <button className="btn" onClick={() => patch({ options: generateOptions(draft.gaps) })} disabled={!draft.gaps.length}>
        Generate fixes
      </button>
      {!draft.gaps.length && <p className="muted">Run the gap analysis first.</p>}
      {draft.options.length > 0 && (
        <table className="out">
          <thead><tr><th>Fix</th><th className="num">Cost</th><th className="num">Weeks</th></tr></thead>
          <tbody>
            {draft.options.map((o) => (
              <tr key={o.id}><td>{o.description}</td><td className="num">{rm(o.costRM)}</td><td className="num">{o.timeWeeks}</td></tr>
            ))}
          </tbody>
        </table>
      )}
      <Todo>Real alternatives and prices per gap. See <code>generateOptions()</code>.</Todo>
    </>
  );
}

function Optimise() {
  const { profile } = useStore();
  const { draft, patch } = useCostDraft();
  return (
    <>
      <button
        className="btn"
        disabled={!draft.options.length}
        onClick={() => {
          const r = optimise(draft.options, profile.availableBudgetRM);
          patch({ chosenOptionIds: r.chosen.map((o) => o.id), totalSwitchingCostRM: r.totalRM, totalTimeWeeks: r.weeks });
        }}
      >
        Find lowest-cost plan
      </button>
      {!draft.options.length && <p className="muted">Generate fixes first.</p>}
      {draft.chosenOptionIds.length > 0 && (
        <div className="grid out">
          <div className="card"><h3>Total switching cost</h3><div className="stat">{rm(draft.totalSwitchingCostRM)}</div></div>
          <div className="card"><h3>Time needed</h3><div className="stat">{draft.totalTimeWeeks} weeks</div></div>
          <div className="card"><h3>Budget</h3><div className="stat">{rm(profile.availableBudgetRM)}</div></div>
        </div>
      )}
      <p className="muted">The total switching cost is passed to “Is it worth it?” automatically.</p>
      <Todo>Real optimiser (budget limit, dependencies between fixes). See <code>optimise()</code>.</Todo>
    </>
  );
}

function Roadmap() {
  const { draft, patch } = useCostDraft();
  const chosen = draft.options.filter((o) => draft.chosenOptionIds.includes(o.id));
  return (
    <>
      <button className="btn" disabled={!chosen.length} onClick={() => patch({ roadmap: buildRoadmap(chosen) })}>
        Build roadmap
      </button>
      {!chosen.length && <p className="muted">Run the cost optimisation first.</p>}
      {draft.roadmap.length > 0 && (
        <table className="out">
          <thead><tr><th>#</th><th>Action</th><th className="num">Cost</th><th className="num">By week</th></tr></thead>
          <tbody>
            {draft.roadmap.map((r) => (
              <tr key={r.order}><td>{r.order}</td><td>{r.action}</td><td className="num">{rm(r.costRM)}</td><td className="num">{r.dueWeek}</td></tr>
            ))}
          </tbody>
        </table>
      )}
      <Todo>Priorities, budget breakdown, document drafts. See <code>buildRoadmap()</code>.</Todo>
    </>
  );
}

export const COST_STEP_COMPONENTS: Record<string, () => React.JSX.Element> = {
  understand: Understand,
  gaps: Gaps,
  options: Options,
  optimise: Optimise,
  roadmap: Roadmap,
};
