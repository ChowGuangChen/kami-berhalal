"use client";

// Shared business profile intake. Both modules read this. Add fields in lib/types.ts first.

import { useEffect, useState } from "react";
import { useStore } from "@/lib/store";
import { MALAYSIAN_STATES } from "@/lib/sample-data";
import type { BusinessProfile, BusinessType } from "@/lib/types";

const TYPES: BusinessType[] = ["restaurant", "cafe", "food-stall", "bakery", "catering", "other"];

export default function ProfilePage() {
  const { profile, saveProfile, loadSample, reset, ready } = useStore();
  const [p, setP] = useState<BusinessProfile>(profile);
  const [saved, setSaved] = useState(false);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- sync form when the stored profile loads or changes
  useEffect(() => setP(profile), [profile]);

  const set = <K extends keyof BusinessProfile>(k: K, v: BusinessProfile[K]) => { setP({ ...p, [k]: v }); setSaved(false); };
  const num = (v: string) => (v === "" ? null : Number(v));

  if (!ready) return <p>Loading…</p>;
  return (
    <>
      <h1>Business profile</h1>
      <p className="lede">Fill in what you know. Nothing is required, and it stays in this browser.</p>
      <div className="row">
        <button className="btn ghost" type="button" onClick={loadSample}>Load sample business</button>
        <button className="btn ghost" type="button" onClick={reset}>Clear everything</button>
      </div>
      <form className="f out" onSubmit={(e) => { e.preventDefault(); saveProfile(p); setSaved(true); }}>
        <fieldset>
          <legend>The business</legend>
          <label>Business name<input value={p.name} onChange={(e) => set("name", e.target.value)} /></label>
          <div className="two">
            <label>Type
              <select value={p.type} onChange={(e) => set("type", e.target.value as BusinessType)}>
                {TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </label>
            <label>Seats<input type="number" min="0" value={p.seats ?? ""} onChange={(e) => set("seats", num(e.target.value))} /></label>
          </div>
          <label>Opening hours<input value={p.openingHours} onChange={(e) => set("openingHours", e.target.value)} placeholder="Mon–Sat, 11:00–22:00" /></label>
          <label>Menu items <small>One per line</small>
            <textarea value={p.menuItems.join("\n")} onChange={(e) => set("menuItems", e.target.value.split("\n"))} />
          </label>
        </fieldset>
        <fieldset>
          <legend>Location</legend>
          <div className="two">
            <label>State
              <select value={p.state} onChange={(e) => set("state", e.target.value)}>
                <option value="">Choose…</option>
                {MALAYSIAN_STATES.map((s) => <option key={s}>{s}</option>)}
              </select>
            </label>
            <label>District / area<input value={p.district} onChange={(e) => set("district", e.target.value)} /></label>
          </div>
          <label>Address<input value={p.address} onChange={(e) => set("address", e.target.value)} /></label>
        </fieldset>
        <fieldset>
          <legend>Money (RM per month)</legend>
          <div className="two">
            <label>Revenue<input type="number" min="0" value={p.monthlyRevenueRM ?? ""} onChange={(e) => set("monthlyRevenueRM", num(e.target.value))} /></label>
            <label>Expenses<input type="number" min="0" value={p.monthlyExpensesRM ?? ""} onChange={(e) => set("monthlyExpensesRM", num(e.target.value))} /></label>
            <label>Budget for going halal <small>one-off</small><input type="number" min="0" value={p.availableBudgetRM ?? ""} onChange={(e) => set("availableBudgetRM", num(e.target.value))} /></label>
          </div>
        </fieldset>
        <fieldset>
          <legend>Staff <small className="muted">(use made-up names in demos)</small></legend>
          {p.employees.map((emp, i) => (
            <div className="two" key={emp.id}>
              <label>Name<input value={emp.name} onChange={(e) => set("employees", p.employees.map((x, j) => j === i ? { ...x, name: e.target.value } : x))} /></label>
              <label>Role<input value={emp.role} onChange={(e) => set("employees", p.employees.map((x, j) => j === i ? { ...x, role: e.target.value } : x))} /></label>
              <label>Muslim?
                <select value={emp.isMuslim == null ? "" : String(emp.isMuslim)} onChange={(e) => set("employees", p.employees.map((x, j) => j === i ? { ...x, isMuslim: e.target.value === "" ? null : e.target.value === "true" } : x))}>
                  <option value="">Prefer not to say</option><option value="true">Yes</option><option value="false">No</option>
                </select>
              </label>
              <button className="btn ghost" type="button" onClick={() => set("employees", p.employees.filter((_, j) => j !== i))}>Remove</button>
            </div>
          ))}
          <button className="btn ghost" type="button" onClick={() => set("employees", [...p.employees, { id: crypto.randomUUID(), name: "", role: "", isMuslim: null, hasHalalTraining: false }])}>
            Add staff member
          </button>
        </fieldset>
        <label>Anything else<textarea value={p.notes} onChange={(e) => set("notes", e.target.value)} /></label>
        <div className="row">
          <button className="btn" type="submit">Save profile</button>
          {saved && <span className="muted" role="status">Saved.</span>}
        </div>
      </form>
    </>
  );
}
