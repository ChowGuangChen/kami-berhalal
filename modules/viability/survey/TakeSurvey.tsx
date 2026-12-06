"use client";

// The survey a respondent fills in on their phone. Asks for phone location (needed for payment),
// then a few questions, then a mobile number for the reward. OWNER: chow.

import { useEffect, useRef, useState } from "react";
import {
  AGE_OPTIONS, CHECK_ANSWER, DRAW_OPTIONS, EAT_NOW_OPTIONS, HALAL_RULE_OPTIONS, HOW_OPTIONS, INTENT_OPTIONS, MEAL_OPTIONS, MIXED_OPTIONS, ORDER_OPTIONS,
  PARTY_OPTIONS, SPEND_BANDS, TASTE_OPTIONS, VISIT_OPTIONS, normalisePhone, type Answers, type Geo, type Nearby, type Often, type Religion, type Stay,
} from "./types";

interface PublicSurvey { id: string; shopName: string; areaLabel: string; rewardRM: number; open: boolean }

function deviceId() {
  try {
    let d = localStorage.getItem("halalpath-device");
    if (!d) { d = crypto.randomUUID(); localStorage.setItem("halalpath-device", d); }
    return d;
  } catch { return ""; }
}

function Choice<T extends string>({ name, label, hint, options, value, onChange }: { name: string; label: string; hint?: string; options: [T, string][]; value: T | undefined; onChange: (v: T) => void }) {
  return (
    <fieldset className="q">
      <legend>{label}{hint && <small> {hint}</small>}</legend>
      <div className="opts">
        {options.map(([v, t]) => (
          <label key={v} className="opt"><input type="radio" name={name} checked={value === v} onChange={() => onChange(v)} /> {t}</label>
        ))}
      </div>
    </fieldset>
  );
}

function Many({ label, options, value, onChange, max }: { label: string; options: [string, string][]; value: string[] | undefined; onChange: (v: string[]) => void; max?: number }) {
  const cur = value ?? [];
  return (
    <fieldset className="q">
      <legend>{label} <small>{max ? `Pick up to ${max}` : "Pick all that apply"}</small></legend>
      <div className="opts wrap">
        {options.map(([v, t]) => (
          <label key={v} className="opt">
            <input type="checkbox" checked={cur.includes(v)} disabled={!!max && !cur.includes(v) && cur.length >= max}
              onChange={(e) => onChange(e.target.checked ? [...cur, v] : cur.filter((x) => x !== v))} /> {t}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function TakeSurvey({ id }: { id: string }) {
  const [s, setS] = useState<PublicSurvey | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [stage, setStage] = useState<"intro" | "form" | "done">("intro");
  const [geo, setGeo] = useState<Geo | null>(null);
  const [geoMsg, setGeoMsg] = useState<string | null>(null);
  const [a, setA] = useState<Partial<Answers>>({ comment: "" });
  const [phone, setPhone] = useState("");
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<{ locationVerified: boolean } | null>(null);
  const started = useRef(0);

  useEffect(() => {
    fetch(`/api/surveys/${id}`).then(async (r) => (r.ok ? setS((await r.json()).survey) : setErr("This survey link isn't valid.")), () => setErr("Couldn't load the survey."));
  }, [id]);

  function locate() {
    if (!window.isSecureContext) { setGeoMsg("Location only works on a secure (https) link. Ask the shop for the https link."); return; }
    if (!navigator.geolocation) { setGeoMsg("This browser can't share location."); return; }
    setGeoMsg("Getting your location…");
    navigator.geolocation.getCurrentPosition(
      (p) => { setGeo({ lat: p.coords.latitude, lon: p.coords.longitude, accuracyM: p.coords.accuracy }); setGeoMsg(null); },
      (e) => setGeoMsg(e.code === 1 ? "Location was blocked. You can still answer, but answers without location can't be paid." : "Couldn't get your location. Try again outdoors or turn on GPS."),
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 60000 },
    );
  }

  const set = <K extends keyof Answers>(k: K) => (v: Answers[K]) => setA((p) => ({ ...p, [k]: v }));
  const muslim = a.religion === "muslim";
  const other = a.religion === "not-muslim";
  const willCome = a.intent != null && a.intent <= 2;
  const needs: unknown[] = [a.religion, a.nearby, a.often, a.age, a.meals?.length, a.spendBand != null, a.party, a.check];
  if (muslim) needs.push(a.halalRule, a.eatNow, a.intent != null, !willCome || a.visits);
  if (other) needs.push(a.often === "never" || a.order, a.stayIfNoPork, a.tasteChange, a.mixedGroup);
  if (s?.rewardRM) needs.push(normalisePhone(phone));
  const done = needs.filter(Boolean).length;
  const complete = done === needs.length;

  async function submit() {
    setSending(true); setErr(null);
    const r = await fetch(`/api/surveys/${id}/responses`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ answers: a, phone, geo, startedAt: started.current, sentAt: Date.now(), deviceId: deviceId() }) }).catch(() => null);
    setSending(false);
    if (!r) { setErr("Couldn't send. Check your connection and try again."); return; }
    const j = await r.json();
    if (!r.ok) { setErr(j.error ?? "Something went wrong."); return; }
    setResult(j); setStage("done");
  }

  if (err && !s) return <p className="todo">{err}</p>;
  if (!s) return <p className="muted">Loading…</p>;
  if (!s.open) return <div className="card"><h1>Survey closed</h1><p>Thanks for your interest. This survey has enough answers.</p></div>;
  const name = s.shopName;

  if (stage === "done") return (
    <div className="card survey">
      <h1>Thank you!</h1>
      <p>Your answer was received. {s.rewardRM > 0 && <>After a quick check, <strong>RM {s.rewardRM.toFixed(2)}</strong> will be sent to your Touch &rsquo;n Go or DuitNow number.</>}</p>
      {!result?.locationVerified && s.rewardRM > 0 && <p className="todo">Your location wasn&apos;t confirmed near {name}, so this answer may not be paid.</p>}
    </div>
  );

  if (stage === "intro") return (
    <div className="survey">
      <p className="eyebrow">Survey · about 3 minutes</p>
      <h1>Would you eat at {name} if it became halal?</h1>
      <p className="lede">{name}{s.areaLabel ? ` (${s.areaLabel})` : ""} is thinking about getting JAKIM halal certification and wants to hear from people nearby.</p>
      {s.rewardRM > 0 && <p><strong>Get RM {s.rewardRM.toFixed(2)}</strong> by Touch &rsquo;n Go or DuitNow for an honest answer.</p>}
      <details>
        <summary>How we check answers and use your data</summary>
        <ul className="small">
          <li>We ask for your phone&apos;s location once, to confirm you&apos;re near the shop. We keep the distance from the shop, not a map of where you are.</li>
          <li>Your mobile number is only used to send the reward, and is deleted after payment.</li>
          <li>Answers are checked automatically (including by AI) for duplicates and careless answers before payment. One reward per person.</li>
          <li>Answers are shared with {name} without your number.</li>
        </ul>
      </details>
      <button className="btn out" onClick={() => { started.current = Date.now(); setStage("form"); locate(); }}>Start</button>
    </div>
  );

  return (
    <div className="survey">
      <h1>{name}</h1>
      <div className={`card ${geo ? "" : "todo"}`} style={{ marginBottom: 16 }}>
        {geo ? <p style={{ margin: 0 }}>✓ Location received (accurate to about {Math.round(geo.accuracyM)} m)</p> : (
          <>
            <p style={{ marginTop: 0 }}><strong>Share your location</strong> to confirm you&apos;re nearby. It&apos;s needed for the reward.</p>
            <button className="btn" type="button" onClick={locate}>Share my location</button>
            {geoMsg && <p className="small">{geoMsg}</p>}
          </>
        )}
      </div>

      <div className="progress" aria-hidden="true"><span style={{ width: `${(100 * done) / needs.length}%` }} /></div>

      <h2>About you</h2>
      <Choice<Religion> name="religion" label="Are you Muslim?" value={a.religion} onChange={set("religion")} options={[["muslim", "Yes"], ["not-muslim", "No"], ["skip", "Prefer not to say"]]} />
      <Choice<string> name="age" label="Your age" value={a.age} onChange={set("age")} options={AGE_OPTIONS} />
      <Choice<Nearby> name="nearby" label={`What brings you near ${name}?`} value={a.nearby} onChange={set("nearby")} options={[["live", "I live nearby"], ["work", "I work nearby"], ["study", "I study nearby"], ["passing", "Just passing by"], ["no", "I'm not near it"]]} />

      <h2>Eating out around here</h2>
      <Many label="When do you eat out around here?" options={MEAL_OPTIONS} value={a.meals} onChange={set("meals")} />
      <Many label="How do you usually get your food?" options={HOW_OPTIONS} value={a.how} onChange={set("how")} />
      <Choice<string> name="spend" label="How much do you usually spend on one meal for yourself?" value={a.spendBand != null ? String(a.spendBand) : undefined}
        onChange={(v) => setA((p) => ({ ...p, spendBand: Number(v), spendRM: SPEND_BANDS[Number(v)][1] }))} options={SPEND_BANDS.map(([l], i) => [String(i), l])} />
      <Choice<string> name="party" label="Who do you usually eat with?" value={a.party} onChange={set("party")} options={PARTY_OPTIONS.map(([v, l]) => [v, l])} />
      <Choice<Often> name="often" label={`How often do you eat at ${name} now?`} value={a.often} onChange={set("often")} options={[["weekly", "Every week"], ["monthly", "A few times a month"], ["rarely", "Rarely"], ["never", "Never"]]} />

      {muslim && (
        <>
          <h2>If {name} went halal</h2>
          <Choice<string> name="rule" label="Today, where do you eat?" value={a.halalRule} onChange={set("halalRule")} options={HALAL_RULE_OPTIONS} />
          <Choice<string> name="now" label={`When you want the kind of food ${name} sells, where do you get it now?`} value={a.eatNow} onChange={set("eatNow")} options={EAT_NOW_OPTIONS} />
          <Choice<string> name="intent" label={`If ${name} got the JAKIM halal logo, how likely are you to eat there at least once a month?`} value={a.intent != null ? String(a.intent) : undefined} onChange={(v) => set("intent")(Number(v))} options={INTENT_OPTIONS.map((t, i) => [String(i), t])} />
          {willCome && <Choice<string> name="visits" label="How often do you think you'd go?" value={a.visits} onChange={set("visits")} options={VISIT_OPTIONS.map(([v, l]) => [v, l])} />}
          <Many label="What would make you try it?" options={DRAW_OPTIONS} value={a.draws} onChange={set("draws")} max={3} />
        </>
      )}
      {other && (
        <>
          <h2>If {name} went halal</h2>
          {a.often !== "never" && <Choice<string> name="order" label={`What do you usually order at ${name}?`} value={a.order} onChange={set("order")} options={ORDER_OPTIONS} />}
          <Choice<Stay> name="stay" label={`If ${name} stopped selling pork and alcohol, would you still eat there?`} value={a.stayIfNoPork} onChange={set("stayIfNoPork")} options={[["yes", "Yes"], ["maybe", "Maybe"], ["no", "No"]]} />
          <Choice<string> name="taste" label="If the taste of your usual dishes changed a little, you would…" value={a.tasteChange} onChange={set("tasteChange")} options={TASTE_OPTIONS} />
          <Choice<string> name="mixed" label="Do you eat with Muslim friends, family or colleagues who can't come here now?" value={a.mixedGroup} onChange={set("mixedGroup")} options={MIXED_OPTIONS} />
        </>
      )}

      <h2>Last bit</h2>
      <Choice<string> name="check" label="To show you're reading carefully, please choose &quot;Sometimes&quot;." value={a.check} onChange={set("check")} options={[["never", "Never"], [CHECK_ANSWER, "Sometimes"], ["often", "Often"]]} />
      <label className="q">Anything else {name} should know? <small>Optional</small>
        <textarea rows={3} maxLength={600} value={a.comment} onChange={(e) => set("comment")(e.target.value)} />
      </label>
      {s.rewardRM > 0 && (
        <label className="q">Touch &rsquo;n Go or DuitNow mobile number, for your RM {s.rewardRM.toFixed(2)}
          <input type="tel" inputMode="tel" placeholder="012-345 6789" value={phone} onChange={(e) => setPhone(e.target.value)} />
          {phone && !normalisePhone(phone) && <small>Enter a Malaysian mobile number starting with 01.</small>}
        </label>
      )}
      {err && <p className="todo">{err}</p>}
      <button className="btn out" disabled={!complete || sending} onClick={submit}>{sending ? "Sending…" : "Send my answers"}</button>
      {!complete && <p className="muted small">{needs.length - done} left to answer{s.rewardRM > 0 ? ", including your number" : ""}.</p>}
    </div>
  );
}
