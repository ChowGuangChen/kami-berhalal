"use client";

// Phase 4 UI: optional paid survey (mock answers) and the re-estimate it feeds. OWNER: chow.

import { useState } from "react";
import { useStore } from "@/lib/store";
import { rm } from "@/lib/finance";
import type { ViabilityResult } from "@/lib/types";
import { deriveFacts, inputsFor } from "../business";
import { adjustWithSurvey, INTENT_LABELS, INTENT_WEIGHTS, runMockSurvey, SURVEY_QUESTIONS, surveyAdvice, surveyCost, YEAR_ONE_RAMP, type SurveyPlan } from "../logic";
import { computeVerdict } from "../verdict";
import { AiExplain } from "./AiPanel";
import { RealSurvey } from "../survey/RealSurvey";
import { DRAW_OPTIONS, EAT_NOW_OPTIONS, HALAL_RULE_OPTIONS, HOW_OPTIONS, MEAL_OPTIONS } from "../survey/types";

function Bars({ title, options, counts, of }: { title: string; options: [string, string][]; counts: Record<string, number>; of: number }) {
  const rows = options.map(([k, l]) => [l, counts[k] ?? 0] as const).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]);
  if (!rows.length) return null;
  return (
    <figure className="out">
      <figcaption>{title}</figcaption>
      <div className="bars">
        {rows.map(([l, n]) => (
          <div className="bar-row" key={l} title={`${l}: ${n} of ${of}`}>
            <span className="bar-label">{l}</span>
            <span className="bar-track"><span className="bar" style={{ width: `${(100 * n) / Math.max(1, of)}%` }} /></span>
            <span className="bar-value">{pct(n / Math.max(1, of))}</span>
          </div>
        ))}
      </div>
    </figure>
  );
}

const pct = (x: number | undefined) => (x == null ? "–" : `${Math.round(x * 100)}%`);

export function SurveyStep({ draft, patch }: { draft: ViabilityResult; patch: (p: Partial<ViabilityResult>) => void }) {
  const { profile } = useStore();
  const [plan, setPlan] = useState<SurveyPlan>({ muslimTarget: 120, nonMuslimTarget: 60, payPerResponseRM: 3, platformFeeShare: 0.15 });
  const [busy, setBusy] = useState(false);
  const facts = deriveFacts(profile, inputsFor(profile, draft.inputs ?? null));
  const inputs = inputsFor(profile, draft.inputs ?? null);
  const c = draft.certification;
  const u = draft.uplift;
  const s = draft.survey;

  const real = <RealSurvey onUse={(r) => patch({ survey: r })} using={!!s && s.isMock === false} />;
  if (!c || !u)
    return (
      <>
        {real}
        <p className="todo out">Open &ldquo;Cost and time&rdquo; and &ldquo;Extra sales&rdquo; first to see whether a survey is worth it.</p>
      </>
    );

  const before = computeVerdict(facts, inputs, c, u, null);
  const certBefore = before.options.find((o) => o.id === "certified")!;
  const advice = surveyAdvice(certBefore.monthlyNetRM);
  const cost = surveyCost(plan);
  const area = u.areaLabel ?? "your area";
  const name = profile.name || "your shop";
  const fill = (q: string) => q.replace("{area}", name + (u.areaLabel ? `, ${area}` : "")).replace(/\{name\}/g, name);
  const after = s ? adjustWithSurvey(u, s) : null;

  const runMock = async () => {
    setBusy(true);
    const res = await runMockSurvey(plan, { areaMuslimShare: u.muslimPopulationShare, halalShareNearby: u.halalShareNearby ?? u.muslimPopulationShare, nonHalalRevenueShare: inputs.nonHalalRevenueShare ?? (inputs.servesPork || inputs.servesAlcohol ? 0.1 : 0), avgBillRM: facts.avgSpendRM ?? 15 });
    patch({ survey: res });
    setBusy(false);
  };
  const sel = (k: keyof SurveyPlan, opts: number[], fmt: (n: number) => string) => (
    <select className="chip" value={plan[k]} onChange={(e) => setPlan({ ...plan, [k]: Number(e.target.value) })}>{opts.map((n) => <option key={n} value={n}>{fmt(n)}</option>)}</select>
  );

  return (
    <>
      <div className={`hero${advice.verdict === "run" ? "" : advice.verdict === "optional" ? "" : " maybe"}`}>
        <p className="eyebrow">Should you run one?</p>
        <div className="big" style={{ fontSize: "clamp(28px,4vw,40px)" }}>{advice.verdict === "run" ? "Yes, before you commit" : advice.verdict === "optional" ? "Optional" : "Probably not"}</div>
        <p>{advice.why}</p>
        <p className="muted small" style={{ marginTop: 8 }}>A survey of {plan.muslimTarget + plan.nonMuslimTarget} people costs about {rm(cost.total)}.</p>
      </div>

      {real}

      {s && after && (
        <>
          <h2>Results <span className="pill">{s.isMock === false ? "Real answers" : "Simulated"}</span></h2>
          <div className="tiles">
            <div className="tile"><span className="k">Answers</span><span className="v">{s.responses}</span><span className="s">{s.muslimResponses} Muslim · paid {rm(s.costPaidRM)}</span></div>
            <div className="tile"><span className="k">Would become regulars</span><span className="v">{pct(s.wouldVisitShare)}</span><span className="s">of Muslims, after discounting</span></div>
            <div className="tile"><span className="k">Regulars who&apos;d leave</span><span className="v">{pct(s.porkLossShare?.likely)}</span><span className="s">we guessed {pct(inputs.loyalCustomerLossShare ?? 0)}</span></div>
            <div className="tile"><span className="k">Extra sales now</span><span className="v">{rm(after.extraMonthlyRevenueRM)}/mo</span><span className="s">was {rm(u.extraMonthlyRevenueRM)}</span></div>
          </div>
          <figure className="out">
            <figcaption>&ldquo;If certified, how likely are you to eat there at least once a month?&rdquo; <span className="muted small">{s.muslimResponses} Muslims</span></figcaption>
            <div className="bars" role="list">
              {(s.intent ?? []).map((n, i) => {
                const share = n / Math.max(1, s.muslimResponses ?? 1);
                return (
                  <div className="bar-row" role="listitem" key={i} title={`${INTENT_LABELS[i]}: ${n} people, counted at ${Math.round(INTENT_WEIGHTS[i] * 100)}%`}>
                    <span className="bar-label">{INTENT_LABELS[i]}</span>
                    <span className="bar-track"><span className="bar" style={{ width: `${share * 100}%` }} /></span>
                    <span className="bar-value">{pct(share)}</span>
                  </div>
                );
              })}
            </div>
          </figure>
          {s.insights && (
            <>
              <div className="tiles">
                <div className="tile"><span className="k">Muslims fine with pork-free, no logo</span><span className="v">{pct(s.insights.porkFreeShare ?? undefined)}</span><span className="s">the rest want the JAKIM logo</span></div>
                <div className="tile"><span className="k">Would come, per month</span><span className="v">{s.insights.visitsPerMonth != null ? `${s.insights.visitsPerMonth.toFixed(1)}×` : "–"}</span><span className="s">said by likely Muslims</span></div>
                <div className="tile"><span className="k">Non-Muslims with Muslim friends</span><span className="v">{pct(s.insights.mixedGroupShare ?? undefined)}</span><span className="s">who can&apos;t come with them now</span></div>
                <div className="tile"><span className="k">Usual group</span><span className="v">{s.insights.partySize != null ? `${s.insights.partySize.toFixed(1)} people` : "–"}</span><span className="s">per visit</span></div>
              </div>
              <Bars title="What would make Muslims try it" options={DRAW_OPTIONS} counts={s.insights.draws} of={s.insights.muslims} />
            </>
          )}
        </>
      )}

      <div className="fold">
        {s?.insights && (
          <>
            <details>
              <summary>When and how people eat</summary>
              <div className="body">
                <Bars title="Meals eaten out around here" options={MEAL_OPTIONS} counts={s.insights.meals} of={s.insights.muslims + s.insights.nonMuslims} />
                <Bars title="How they get food" options={HOW_OPTIONS} counts={s.insights.how} of={s.insights.muslims + s.insights.nonMuslims} />
              </div>
            </details>
            <details>
              <summary>How strict Muslims nearby are</summary>
              <div className="body">
                <Bars title="Where they eat today" options={HALAL_RULE_OPTIONS} counts={s.insights.halalRule} of={s.insights.muslims} />
                <Bars title="Where they get this kind of food now" options={EAT_NOW_OPTIONS} counts={s.insights.eatNow} of={s.insights.muslims} />
                <p className="muted small">The &ldquo;go pork-free, no certificate&rdquo; option on the last step uses the first chart.</p>
              </div>
            </details>
          </>
        )}
        {s && after && (
          <>
            <details>
              <summary>What changed in the estimate</summary>
              <div className="body table-wrap">
                <table>
                  <thead><tr><th></th><th className="num">Before</th><th className="num">After</th></tr></thead>
                  <tbody>
                    <tr><td>Share of the gap won in year one</td><td className="num">{pct(u.captureUsed?.likely)}</td><td className="num">{pct(after.captureUsed?.likely)}</td></tr>
                    <tr><td>Regulars who leave</td><td className="num">{pct(inputs.loyalCustomerLossShare ?? 0)}</td><td className="num">{pct(s.porkLossShare?.likely)}</td></tr>
                    <tr><td>Bill of new customers</td><td className="num">{rm(facts.avgSpendRM)}</td><td className="num">{rm(s.avgSpendRM)}</td></tr>
                    <tr><td>Extra customers a month</td><td className="num">{u.extraMonthlyCustomers}</td><td className="num">{after.extraMonthlyCustomers}</td></tr>
                    <tr><td>Extra sales a month</td><td className="num">{rm(u.extraMonthlyRevenueRM)}</td><td className="num">{rm(after.extraMonthlyRevenueRM)}</td></tr>
                  </tbody>
                </table>
                <p className="muted small">{pct(INTENT_WEIGHTS[0])} of &ldquo;very likely&rdquo; and {pct(INTENT_WEIGHTS[1])} of &ldquo;likely&rdquo; count as real regulars, because people overstate. Then a {pct(YEAR_ONE_RAMP)} year-one ramp. Visits above once a month count at half, up to 2.5 a month.</p>
              </div>
            </details>
            <details>
              <summary>What people wrote <span className="muted">{(s.comments ?? []).length}</span></summary>
              <ul className="body">{(s.comments ?? []).map((t) => <li key={t}>{t}</li>)}</ul>
            </details>
            <details>
              <summary>Gemini&apos;s reading of the answers</summary>
              <div className="body">
                <AiExplain
                  label="Summarise the survey"
                  request={() => ({
                    task: "survey-analysis",
                    instructions: "Reply with JSON only: {\"summary\": \"4 short bullet lines separated by \\n: what the numbers say, the top 2 themes in the comments, one concrete change to the offer that would raise the Muslim uptake (price, menu, delivery, visible certificate), and whether the survey makes certification look better or worse than before\", \"themes\": [\"...\"]}",
                    input: { business: { name, type: profile.type, menu: profile.menuItems, area }, beforeSurvey: { capture: u.captureUsed, regularsLeaving: inputs.loyalCustomerLossShare, extraSalesRM: u.extraMonthlyRevenueRM }, survey: { ...s, comments: s.comments }, afterSurvey: { capture: after.captureUsed, extraSalesRM: after.extraMonthlyRevenueRM } },
                    mock: JSON.stringify({ summary: offlineSurveySummary(u.extraMonthlyRevenueRM, after.extraMonthlyRevenueRM, s.porkLossShare?.likely ?? 0, inputs.loyalCustomerLossShare ?? 0) }),
                  })}
                />
              </div>
            </details>
          </>
        )}
        <details>
          <summary>Practise with simulated answers <span className="muted">no real people</span></summary>
          <div className="body">
            <div className="numbers">
              <label>Muslims asked{sel("muslimTarget", [30, 60, 120, 200], (n) => `${n}`)}</label>
              <label>Non-Muslims asked{sel("nonMuslimTarget", [0, 30, 60, 100], (n) => `${n}`)}</label>
              <label>Cash per answer{sel("payPerResponseRM", [1, 2, 3, 5, 8], (n) => `RM ${n}`)}</label>
            </div>
            <div className="row">
              <button className="btn ghost" disabled={busy} onClick={runMock}>{busy ? "Collecting answers…" : s ? "Simulate again" : `Simulate (${rm(cost.total)})`}</button>
              {s && <button className="link" onClick={() => patch({ survey: null })}>Remove survey from the estimate</button>}
            </div>
          </div>
        </details>
        <details>
          <summary>The questions <span className="muted">{SURVEY_QUESTIONS.length}</span></summary>
          <ol className="body">{SURVEY_QUESTIONS.map((q) => <li key={q.q}>{fill(q.q)} <span className="muted small">({q.who})</span></li>)}</ol>
        </details>
      </div>
    </>
  );
}

function offlineSurveySummary(beforeRev: number, afterRev: number, lossNow: number, lossGuess: number) {
  const up = afterRev >= beforeRev;
  return [
    `- The survey puts extra sales at ${rm(afterRev)} a month, ${up ? "above" : "below"} the ${rm(beforeRev)} estimated from census data alone.`,
    `- ${Math.round(lossNow * 100)}% of non-Muslim regulars say they might stop coming, against your guess of ${Math.round(lossGuess * 100)}%.`,
    `- Common themes: people want to see the JAKIM logo and Muslim kitchen staff, and price matters because cheap halal options are nearby.`,
    `- Try a halal set under RM 12 and push delivery to the office crowd: that targets the hesitant "not sure" group.`,
  ].join("\n");
}
