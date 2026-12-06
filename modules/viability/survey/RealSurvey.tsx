"use client";

// Owner side of the real survey: create a link and QR code, watch answers arrive with their fraud checks,
// approve or reject each one, see who to pay, and feed accepted answers into the estimate. OWNER: chow.

import { useCallback, useEffect, useState } from "react";
import QRCode from "qrcode";
import { useStore } from "@/lib/store";
import { rm } from "@/lib/finance";
import type { SurveyResult } from "@/lib/types";
import { INTENT_OPTIONS, type OwnerResponse, type Survey } from "./types";
import { counts, realSurveyResult } from "./aggregate";

const KEY = "halal-platform:real-survey";
const AREA_KEY = "halal-platform:viability-area";

interface Saved { id: string; token: string }

const VERDICT_TEXT = { pay: "✓ Pay", check: "⚠ Check", reject: "✗ Reject" } as const;
const STATUS_TEXT = { pending: "Not reviewed", approved: "Approved", rejected: "Rejected", paid: "Paid" } as const;

export function RealSurvey({ onUse, using }: { onUse: (r: SurveyResult | null) => void; using: boolean }) {
  const { profile } = useStore();
  const [saved, setSaved] = useState<Saved | null>(null);
  const [survey, setSurvey] = useState<Survey | null>(null);
  const [responses, setResponses] = useState<OwnerResponse[]>([]);
  const [qr, setQr] = useState<string | null>(null);
  const [form, setForm] = useState({ rewardRM: 3, target: 100, radiusKm: 2 });
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [origin, setOrigin] = useState("");

  useEffect(() => {
    try {
      const raw = localStorage.getItem(KEY);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time load from browser storage
      if (raw) setSaved(JSON.parse(raw));
    } catch { /* ignore */ }
    setOrigin(window.location.origin);
  }, []);

  const refresh = useCallback(async () => {
    if (!saved) return;
    const r = await fetch(`/api/surveys/${saved.id}?token=${encodeURIComponent(saved.token)}`).catch(() => null);
    if (!r?.ok) { setMsg("Couldn't load the survey. It may have been deleted from this computer."); return; }
    const j = await r.json();
    setSurvey(j.survey);
    setResponses(j.responses ?? []);
  }, [saved]);

  useEffect(() => {
    if (!saved) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- load once, then poll for new answers
    refresh();
    const t = setInterval(refresh, 15000);
    return () => clearInterval(t);
  }, [saved, refresh]);

  const link = saved ? `${origin}/s/${saved.id}` : "";
  useEffect(() => {
    if (!link) return;
    QRCode.toDataURL(link, { margin: 1, width: 360 }).then(setQr, () => setQr(null));
  }, [link]);

  async function create() {
    // The shop's location: from Your shop (Google), else from the "Extra sales" step.
    let area: { lat?: number; lon?: number; placeLabel?: string } = {};
    try { area = JSON.parse(localStorage.getItem(AREA_KEY) ?? "{}"); } catch { /* ignore */ }
    const lat = profile.lat ?? area.lat, lon = profile.lon ?? area.lon;
    if (lat == null || lon == null || Number.isNaN(lat) || Number.isNaN(lon)) {
      setMsg("We need your shop's location first. Find your shop on “Your shop”, or open the “Extra sales” step.");
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      const r = await fetch("/api/surveys", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ shopName: profile.name || "Our shop", areaLabel: area.placeLabel || [profile.district, profile.state].filter(Boolean).join(", "), lat, lon, radiusM: form.radiusKm * 1000, rewardRM: form.rewardRM, target: form.target }) });
      const j = await r.json().catch(() => null);
      if (!r.ok || !j?.survey) { setMsg(j?.error ?? `Couldn't create the survey (server error ${r.status}). Check the terminal running the app.`); return; }
      const s = { id: j.survey.id, token: j.token };
      localStorage.setItem(KEY, JSON.stringify(s));
      setSaved(s);
    } catch {
      setMsg("Couldn't reach the app's server. Is it still running?");
    } finally {
      setBusy(false);
    }
  }

  async function setStatus(id: string, status: OwnerResponse["status"]) {
    if (!saved) return;
    await fetch(`/api/surveys/${saved.id}/responses/${id}?token=${encodeURIComponent(saved.token)}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ status }) });
    refresh();
  }

  async function setOpen(open: boolean) {
    if (!saved) return;
    await fetch(`/api/surveys/${saved.id}?token=${encodeURIComponent(saved.token)}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ open }) });
    refresh();
  }

  if (!saved) {
    return (
      <div className="card out">
        <h3>Run a real survey</h3>
        <p style={{ marginTop: 0 }}>You get a link and a QR code. People nearby answer on their phone and leave an e-wallet number. Each answer is checked for fraud before you pay it.</p>
        <div className="numbers">
          <label>Cash per answer<select className="chip" value={form.rewardRM} onChange={(e) => setForm({ ...form, rewardRM: Number(e.target.value) })}>{[1, 2, 3, 5, 8, 10].map((n) => <option key={n} value={n}>RM {n}</option>)}</select></label>
          <label>Answers wanted<select className="chip" value={form.target} onChange={(e) => setForm({ ...form, target: Number(e.target.value) })}>{[30, 50, 100, 150, 200, 300].map((n) => <option key={n} value={n}>{n}</option>)}</select></label>
          <label>Must be within<select className="chip" value={form.radiusKm} onChange={(e) => setForm({ ...form, radiusKm: Number(e.target.value) })}>{[0.5, 1, 1.5, 2, 3, 5].map((n) => <option key={n} value={n}>{n} km</option>)}</select></label>
        </div>
        <div className="row">
          <button className="btn" disabled={busy} onClick={create}>{busy ? "Creating…" : <>Create survey link <span className="arr">→</span></>}</button>
          <span className="muted small">Up to {rm(form.rewardRM * form.target)}, paid by you from your e-wallet.</span>
        </div>
        {msg && <p className="todo">{msg}</p>}
      </div>
    );
  }

  const insecure = origin.startsWith("http://") && !/localhost|127\.0\.0\.1/.test(origin);
  const local = /localhost|127\.0\.0\.1/.test(origin);
  const n = (f: (r: OwnerResponse) => boolean) => responses.filter(f).length;
  const toPay = responses.filter((r) => r.status === "approved");
  const result = realSurveyResult(responses, survey?.rewardRM ?? 0);
  const sorted = [...responses].sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));

  return (
    <div className="out">
      <div className="card">
        <h3>Your survey link {survey && !survey.open && <span className="pill">Closed</span>}</h3>
        <div style={{ display: "flex", gap: 20, flexWrap: "wrap", alignItems: "center" }}>
          {/* eslint-disable-next-line @next/next/no-img-element -- QR is a generated data URL */}
          {qr && <img className="qr" src={qr} alt="QR code for the survey link" />}
          <div style={{ flex: 1, minWidth: 240 }}>
            <p><a href={link} target="_blank" rel="noreferrer">{link}</a></p>
            <div className="row" style={{ marginTop: 0 }}>
              <button className="btn ghost small" onClick={() => navigator.clipboard?.writeText(link)}>Copy link</button>
              {qr && <a className="btn ghost small" href={qr} download="survey-qr.png">Download QR</a>}
              <button className="btn ghost small" onClick={refresh}>Refresh</button>
              {survey && <button className="btn ghost small" onClick={() => setOpen(!survey.open)}>{survey.open ? "Close survey" : "Reopen survey"}</button>}
            </div>
            {(insecure || local) && (
              <p className="todo small">
                {local ? "This link only works on this computer." : "Phones can't share location on an http link."} For phones, open Kami Ber-Halal through an https link, e.g. run <code>npx cloudflared tunnel --url http://localhost:3000</code> and use the https address it prints. Then come back to this page there to get the right QR code.
              </p>
            )}
            <p className="muted small" style={{ margin: 0 }}>Share it on your tables, WhatsApp status, campus and office group chats, and near the surau. Aim for Muslims nearby, not just your regulars.</p>
          </div>
        </div>
      </div>

      <div className="tiles">
        <div className="tile"><span className="k">Answers</span><span className="v">{responses.length}{survey ? ` / ${survey.target}` : ""}</span><span className="s">{n((r) => r.locationVerified)} verified nearby</span></div>
        <div className="tile"><span className="k">Checks say</span><span className="v"><span className="v-pay">{n((r) => r.verdict === "pay")}</span> · <span className="v-check">{n((r) => r.verdict === "check")}</span> · <span className="v-reject">{n((r) => r.verdict === "reject")}</span></span><span className="s">pay · check · reject</span></div>
        <div className="tile"><span className="k">Counted</span><span className="v">{n(counts)}</span><span className="s">{n((r) => counts(r) && r.answers.religion === "muslim")} Muslim, {n((r) => counts(r) && r.answers.religion === "not-muslim")} non-Muslim</span></div>
      </div>

      {toPay.length > 0 && (
        <>
          <h3 className="out">To pay ({toPay.length} × {rm(survey?.rewardRM ?? 0)} = {rm(toPay.length * (survey?.rewardRM ?? 0))})</h3>
          <table><tbody>{toPay.map((r) => <tr key={r.id}><td className="nowrap">{r.phone}</td><td className="num">{rm(survey?.rewardRM ?? 0)}</td><td><button className="btn ghost small" onClick={() => setStatus(r.id, "paid")}>Mark paid</button></td></tr>)}</tbody></table>
          <p className="muted small">Pay from your Touch &rsquo;n Go or bank app to each number, then mark it paid. Numbers are only for payment; delete them after.</p>
        </>
      )}

      {responses.length === 0 ? <p className="muted out">No answers yet. This page checks for new ones every 15 seconds.</p> : (
        <details className="out"><summary>Every answer <span className="muted">{responses.length}</span></summary>
        <div className="table-wrap body">
          <table className="factors">
            <thead><tr><th>When</th><th>Who</th><th>Answer</th><th className="num">Distance</th><th className="num">Trust</th><th>Check result</th><th>You</th></tr></thead>
            <tbody>
              {sorted.map((r) => (
                <tr key={r.id}>
                  <td className="nowrap small">{new Date(r.submittedAt).toLocaleString("en-MY", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}<br /><span className="muted">{r.seconds} s</span></td>
                  <td className="small">{r.answers.religion === "muslim" ? "Muslim" : r.answers.religion === "not-muslim" ? "Non-Muslim" : "Not said"}<br /><span className="muted">{r.answers.nearby}, eats here {r.answers.often}</span></td>
                  <td className="small">{r.answers.intent != null ? `${INTENT_OPTIONS[r.answers.intent]}, RM ${r.answers.spendRM ?? "?"}` : r.answers.stayIfNoPork ? `Would stay: ${r.answers.stayIfNoPork}` : "–"}{r.answers.comment && <><br /><span className="muted">&ldquo;{r.answers.comment}&rdquo;</span></>}</td>
                  <td className="num small">{r.distanceM == null ? "No location" : r.distanceM < 1000 ? `${r.distanceM} m` : `${(r.distanceM / 1000).toFixed(1)} km`}{r.locationVerified && <><br /><span className="v-pay">✓ nearby</span></>}</td>
                  <td className="num"><span className={`trust v-${r.verdict}`}>{r.trust}</span></td>
                  <td className="small"><strong className={`v-${r.verdict}`}>{VERDICT_TEXT[r.verdict]}</strong>
                    {r.flags.length > 0 && <ul className="plain" style={{ margin: "4px 0" }}>{r.flags.map((f) => <li key={f.code}>{f.hard ? "✗" : "⚠"} {f.text}</li>)}</ul>}
                    <br />{r.gemini ? <span className="muted">Gemini: {r.gemini.reason}</span> : <span className="muted">Gemini check unavailable</span>}
                  </td>
                  <td className="small">
                    <span className="pill">{STATUS_TEXT[r.status]}</span>
                    <div className="row" style={{ marginTop: 6, gap: 4 }}>
                      {r.status !== "approved" && r.status !== "paid" && <button className="btn ghost small" onClick={() => setStatus(r.id, "approved")}>Approve</button>}
                      {r.status !== "rejected" && r.status !== "paid" && <button className="btn ghost small" onClick={() => setStatus(r.id, "rejected")}>Reject</button>}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        </details>
      )}

      <div className="row">
        <button className="btn" disabled={!result} onClick={() => onUse(result)}>{using ? "Update the estimate with these answers" : "Use these answers in the estimate"}</button>
        <button className="btn ghost" onClick={() => { if (confirm("Start a new survey? This one stays saved on this computer but won't show here.")) { localStorage.removeItem(KEY); setSaved(null); setSurvey(null); setResponses([]); } }}>Start a new survey</button>
      </div>
      {!result && <p className="muted small">The estimate needs at least one accepted Muslim answer.</p>}
    </div>
  );
}
