"use client";

// Final step: is it worth it? Three options, ranges, break-even points and an AI-written summary. OWNER: chow.

import Link from "next/link";
import { Fragment } from "react";
import { useStore } from "@/lib/store";
import { rm } from "@/lib/finance";
import type { Range, ViabilityResult } from "@/lib/types";
import { deriveFacts, inputsFor } from "../business";
import { computeVerdict, fmtMonths, type OptionResult } from "../verdict";
import { AiExplain } from "./AiPanel";

const rr = (x: Range, suffix = "") => `${rm(x.low)} to ${rm(x.high)}${suffix}`;
const pct = (x: number | null) => (x == null ? "–" : `${Math.round(x * 100)}%`);

export function VerdictStep({ draft }: { draft: ViabilityResult }) {
  const { profile, cost } = useStore();
  const c = draft.certification;
  const u = draft.uplift;
  if (!c || !u) return <p className="todo">Open “Extra sales” first. The verdict uses its numbers.</p>;
  const inputs = inputsFor(profile, draft.inputs ?? null);
  const facts = deriveFacts(profile, inputs);
  const v = computeVerdict(facts, inputs, c, u, draft.survey);
  const cert = v.options.find((o) => o.id === "certified")!;
  const tone = v.label === "Not worth it" ? "no" : v.label === "Borderline" ? "maybe" : "yes";
  const maxSwing = Math.max(1, ...v.swing.map((s) => Math.max(Math.abs(s.low), Math.abs(s.high))));

  return (
    <>
      <div className={`hero${tone === "no" ? " bad" : tone === "maybe" ? " maybe" : ""}`}>
        <p className="eyebrow">{v.usedSurvey ? "With your survey" : "Before a survey"}</p>
        <div className="big">{v.label}</div>
        <p>{v.headline}</p>
        {c.switchingIsStub && <p className="muted small" style={{ marginTop: 8 }}>Kitchen fix costs are a placeholder until <Link href="/cost">Cost to go halal</Link> is run.</p>}
      </div>
      <div className="grid out">
        {v.options.map((o) => <OptionCard key={o.id} o={o} best={o.id === v.best.id} />)}
      </div>
      {!draft.survey && (v.label === "Borderline" || v.label === "Likely worth it") && (
        <p className="small"><Link href="/viability/survey">Ask locals</Link> to replace the biggest guess with real answers.</p>
      )}

      <div className="fold">
        <details>
          <summary>Each month, once certified <span className="muted">{rm(cert.monthlyNetRM.likely)} net</span></summary>
          <div className="body table-wrap">
            <table>
              <tbody>
                <tr><td>Profit from new customers</td><td className="num">+{rm(cert.monthlyGainRM.likely)}</td><td className="num muted">{rr(cert.monthlyGainRM)}</td></tr>
                <tr><td>Profit lost from dropped dishes and regulars</td><td className="num">−{rm(cert.monthlyLossRM.likely)}</td><td className="num muted">{rr(cert.monthlyLossRM)}</td></tr>
                <tr><td>Extra running cost</td><td className="num">−{rm(cert.monthlyCostRM.likely)}</td><td className="num muted">{rr(cert.monthlyCostRM)}</td></tr>
                <tr><th>Net each month</th><th className="num">{rm(cert.monthlyNetRM.likely)}</th><td className="num muted">{rr(cert.monthlyNetRM)}</td></tr>
                <tr><td>One-off cost</td><td className="num">{rm(cert.upfrontRM.likely)}</td><td className="num muted">{rr(cert.upfrontRM)}</td></tr>
              </tbody>
            </table>
            <p className="muted small">Profit uses {pct(facts.grossMarginShare)} kept from each RM{facts.grossMarginSource === "default" ? " (typical; change it under Numbers behind this)" : ""}.</p>
          </div>
        </details>
        <details>
          <summary>Where the money goes <span className="muted">{c.lines?.length ?? 0} items</span></summary>
          <div className="body table-wrap">
            <table>
              <tbody>
                {(["one-off", "monthly"] as const).map((kind) => (
                  <Fragment key={kind}>
                    <tr><th colSpan={2}>{kind === "one-off" ? "Once" : "Every month after"}</th></tr>
                    {(c.lines ?? []).filter((l) => l.kind === kind).map((l) => (
                      <tr key={l.label} title={l.basis}>
                        <td>{l.label}<br /><span className="muted small">{l.basis}{l.sourceUrl && <> <a href={l.sourceUrl} target="_blank" rel="noreferrer">Source</a></>}</span></td>
                        <td className="num">{rm(l.amountRM.likely)}</td>
                      </tr>
                    ))}
                  </Fragment>
                ))}
              </tbody>
            </table>
            <p className="muted small">The kitchen and menu fixes come from <Link href="/cost/budget">Cost to go halal</Link>. About {Math.round(c.timeWeeksRange?.likely ?? c.timeWeeks)} weeks until the certificate.</p>
          </div>
        </details>
        <details>
          <summary>What would change the answer</summary>
          <div className="body">
            <ul style={{ marginTop: 0 }}>
              {v.breakEvenLossShare != null && (
                <li>
                  {v.breakEvenLossShare <= 0
                    ? "Even if no regulars leave, the dropped dishes and running cost outweigh the new customers."
                    : <>Breaks even if fewer than <strong>{pct(Math.min(1, v.breakEvenLossShare))}</strong> of your regulars leave{v.usedSurvey ? "" : ` (we assume ${pct(inputs.loyalCustomerLossShare ?? 0)})`}.</>}
                </li>
              )}
              {v.breakEvenCapture != null && (
                <li>Breaks even if you win <strong>{pct(Math.max(0, v.breakEvenCapture))}</strong> of the Muslim customers you&apos;re missing in year one{u.captureUsed ? ` (estimate: ${pct(u.captureUsed.likely)})` : ""}.</li>
              )}
            </ul>
            <figure className="out">
              <figcaption><span className="muted small">How far each unknown moves the monthly net, from its low to its high case</span></figcaption>
              <div className="bars">
                {v.swing.map((s) => (
                  <div className="bar-row swing" key={s.name} title={`${s.name}: ${rm(s.low)} to +${rm(s.high)} a month`}>
                    <span className="bar-label">{s.name}</span>
                    <span className="bar-track split">
                      <span className="neg"><span className="bar down" style={{ width: `${(Math.abs(Math.min(0, s.low)) / maxSwing) * 100}%` }} /></span>
                      <span className="pos"><span className="bar" style={{ width: `${(Math.max(0, s.high) / maxSwing) * 100}%` }} /></span>
                    </span>
                    <span className="bar-value">{rm(s.low)} / +{rm(s.high)}</span>
                  </div>
                ))}
              </div>
            </figure>
          </div>
        </details>
        <details>
          <summary>Decision summary by Gemini</summary>
          <div className="body">
            <AiExplain
              label="Write my decision summary"
              request={() => ({
                task: "viability-verdict",
                instructions: "Write 5 short lines for the owner: the recommendation in one sentence (which of the three options, and when), the two numbers that matter most, the main risk, what to do in the next 30 days, and one honest caveat about the data. No headings, no bullets longer than 25 words.",
                input: { business: { name: profile.name, type: profile.type, area: u.areaLabel }, verdict: { label: v.label, headline: v.headline, options: v.options.map((o) => ({ title: o.title, upfront: o.upfrontRM, monthlyNet: o.monthlyNetRM, payback: o.paybackMonths, firstYearRoi: o.firstYearRoi })), breakEvenLossShare: v.breakEvenLossShare, breakEvenCapture: v.breakEvenCapture, usedSurvey: v.usedSurvey, switchingCostIsPlaceholder: !cost } },
                mock: offlineSummary(v.label, v.best, cert, v.usedSurvey),
              })}
            />
          </div>
        </details>
      </div>
    </>
  );
}

function OptionCard({ o, best }: { o: OptionResult; best: boolean }) {
  return (
    <div className={`card option${best ? " best" : ""}`}>
      <p className="owner">{best ? "Best option" : o.id === "stay" ? "Yardstick" : "Option"}</p>
      <h3 style={{ color: "var(--ink)", fontSize: 16, fontFamily: "var(--head)" }}>{o.title}</h3>
      {o.id === "stay" ? (
        <p className="muted">Nothing changes. Use this as the yardstick.</p>
      ) : (
        <>
          <div className={`stat${o.paybackMonths == null ? " bad" : ""}`}>{o.paybackMonths == null ? "Never pays back" : `Pays back in ${fmtMonths(o.paybackMonths)}`}</div>
          <dl className="kv">
            <dt>One-off cost</dt><dd>{rm(o.upfrontRM.likely)}</dd>
            <dt>Net per month</dt><dd>{rm(o.monthlyNetRM.likely)}<br /><span className="muted small">({rm(o.monthlyNetRM.low)} to {rm(o.monthlyNetRM.high)})</span></dd>
            <dt>First-year ROI</dt><dd>{o.firstYearRoi == null ? "Loses money" : pct(o.firstYearRoi)}</dd>
            <dt>First-year result</dt><dd>{rm(o.firstYearNetRM.likely)}</dd>
          </dl>
        </>
      )}
      {o.notes.map((n) => <p key={n} className="muted small">{n}</p>)}
    </div>
  );
}

function offlineSummary(label: string, best: OptionResult, cert: OptionResult, usedSurvey: boolean) {
  return [
    `- Recommendation: ${best.id === "certified" ? "get certified" : best.id === "pork-free" ? "go pork-free first, and revisit certification later" : "don't change for now"} (${label.toLowerCase()}).`,
    `- Certification costs about ${rm(cert.upfrontRM.likely)} up front and nets ${rm(cert.monthlyNetRM.likely)} a month after that.`,
    `- Main risk: losing regulars who come for the pork dishes, while new Muslim customers take months to build.`,
    `- Next 30 days: ${usedSurvey ? "test one halal set menu at lunch and count Muslim customers" : "run the market survey, then decide"}.`,
    `- Caveat: area data is census-level and competitor counts come from OpenStreetMap, so treat the ranges, not the single number, as the answer.`,
  ].join("\n");
}
