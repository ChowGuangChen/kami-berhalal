"use client";

// Shared business profile. Type the shop name: Google Places fills the address, hours, price level and so on,
// Gemini fills the likely menu and seats. The owner only adds what no one else can know (money, staff).
// Both modules read this. Add fields in lib/types.ts first.

import Link from "next/link";
import { useState } from "react";
import { useStore } from "@/lib/store";
import { MALAYSIAN_STATES } from "@/lib/sample-data";
import { rm } from "@/lib/finance";
import type { BusinessProfile, BusinessType, Employee } from "@/lib/types";
import type { Candidate } from "@/app/api/lookup/route";
import { screenMenu } from "@/modules/viability/business";

const TYPES: [BusinessType, string][] = [["restaurant", "Restaurant"], ["cafe", "Café"], ["food-stall", "Food stall"], ["bakery", "Bakery"], ["catering", "Catering"], ["other", "Other"]];
const PRICE = ["", "RM 1–20 a head", "RM 20–40 a head", "RM 40–80 a head", "RM 80+ a head"];
type Src = "google" | "gemini" | "you";

function typeFromGoogle(t: string): BusinessType {
  if (/caf|coffee|tea|dessert|juice/i.test(t)) return "cafe";
  if (/bak|pastry|cake/i.test(t)) return "bakery";
  if (/food court|hawker|stall|kopitiam/i.test(t)) return "food-stall";
  if (/cater/i.test(t)) return "catering";
  return "restaurant";
}

export default function ProfilePage() {
  const { profile: p, saveProfile, loadSample, reset, ready } = useStore();
  const [q, setQ] = useState("");
  const [cands, setCands] = useState<Candidate[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [manual, setManual] = useState(false);
  const [editing, setEditing] = useState(false);
  const [dish, setDish] = useState("");

  const src = (k: string) => p.sources?.[k];
  /** Save a change straight away, and mark it as the owner's. */
  const set = (patch: Partial<BusinessProfile>, by: Src = "you") =>
    saveProfile({ ...p, ...patch, sources: { ...p.sources, ...Object.fromEntries(Object.keys(patch).map((k) => [k, by])) } });

  async function search() {
    if (!q.trim()) return;
    setNote(null); setCands(null); setBusy("Looking on Google Maps…");
    try {
      const res = await fetch("/api/lookup", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ query: q }) });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error);
      setCands(j.candidates);
      if (!j.candidates.length) setNote("Nothing found. Try adding the area, e.g. “Restoran Sedap, Bukit Jalil”, or fill it in by hand.");
    } catch (e) {
      setNote(`Search isn't available right now (${e instanceof Error ? e.message : "error"}). You can fill it in by hand.`);
      setManual(true);
    } finally { setBusy(null); }
  }

  async function choose(c: Candidate) {
    setCands(null); setManual(false);
    const g: Partial<BusinessProfile> = {
      name: c.name, address: c.address, state: c.state, district: c.district, lat: c.lat, lon: c.lon, placeId: c.placeId,
      type: typeFromGoogle(c.type), cuisine: c.type, priceLevel: c.priceLevel, rating: c.rating, reviews: c.reviews,
      openingHours: c.hours, phone: c.phone, website: c.website, servesAlcohol: c.servesAlcohol,
    };
    const base: BusinessProfile = { ...p, ...g, sources: Object.fromEntries(Object.entries(g).filter(([, v]) => v != null && v !== "").map(([k]) => [k, "google"])) as Record<string, Src> };
    saveProfile(base);
    setBusy("Gemini is reading about your shop: menu, seats…");
    try {
      const res = await fetch("/api/lookup/details", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ candidate: c }) });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error);
      const add: Partial<BusinessProfile> = { menuItems: d.menuItems ?? [], servesPork: d.servesPork ?? null };
      if (d.seats != null) add.seats = d.seats;
      if (!c.type && d.type) add.type = d.type;
      saveProfile({ ...base, ...add, notes: d.note ?? base.notes, sources: { ...base.sources, menuItems: "gemini", ...(d.seats != null ? { seats: "gemini" } : {}), ...(d.servesPork != null ? { servesPork: "gemini" } : {}) } });
    } catch {
      setNote("Gemini couldn't fill in the menu this time. Add a few dishes below.");
    } finally { setBusy(null); }
  }

  if (!ready) return <p className="muted">Loading…</p>;
  const found = !!p.name;
  const menu = screenMenu(p.menuItems);
  const muslim = p.employees.filter((e) => e.isMuslim).length;
  const setStaff = (total: number, mus: number) => {
    const list: Employee[] = Array.from({ length: total }, (_, i) => ({
      ...(p.employees[i] ?? { id: crypto.randomUUID(), name: `Staff ${i + 1}`, role: "", hasHalalTraining: false }),
      isMuslim: i < mus,
    }));
    set({ employees: list });
  };
  const numSel = (k: "monthlyRevenueRM" | "monthlyExpensesRM" | "availableBudgetRM") => (
    <input type="number" inputMode="numeric" min="0" step="500" placeholder="RM" value={p[k] ?? ""} onChange={(e) => set({ [k]: e.target.value === "" ? null : Number(e.target.value) })} />
  );
  const tag = (k: string) => src(k) && <span className={`src ${src(k)}`}>{src(k) === "you" ? "You" : src(k) === "google" ? "Google" : "Gemini"}</span>;

  return (
    <>
      <p className="eyebrow">Your shop</p>
      <h1>{found ? p.name : "Find your shop"}</h1>
      <p className="lede">{found ? "Filled in from Google Maps and Gemini. Check it, then add the few things only you know." : "Type its name. We look it up and fill in the rest."}</p>

      <form className="search out" onSubmit={(e) => { e.preventDefault(); search(); }} role="search">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={found ? "Search for a different shop" : "e.g. Restoran Sedap, Bukit Jalil"} aria-label="Shop name" autoFocus={!found} />
        <button className="btn" type="submit" disabled={!!busy}>Search <span className="arr">→</span></button>
      </form>
      {cands && cands.length > 0 && (
        <ul className="cands" aria-label="Pick your shop">
          {cands.map((c) => (
            <li key={c.placeId}>
              <button type="button" onClick={() => choose(c)}>
                <span className="nm">{c.name}</span>
                <span className="ad">{c.type ? `${c.type} · ` : ""}{c.address}</span>
                <span className="rt">{c.rating ? `${c.rating.toFixed(1)}★ · ${(c.reviews ?? 0).toLocaleString("en-MY")}` : ""}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {busy && <p className="status" role="status">{busy}</p>}
      {note && <p className="todo">{note}</p>}
      <div className="row small">
        <button type="button" className="link" onClick={loadSample}>Use the sample shop</button>
        {!found && !manual && <button type="button" className="link" onClick={() => setManual(true)}>Fill in by hand</button>}
        {found && <button type="button" className="link" onClick={() => { if (confirm("Clear your shop and all results?")) reset(); }}>Start over</button>}
      </div>

      {(found || manual) && (
        <>
          <h2>The shop <button type="button" className="link" style={{ marginLeft: 12, fontFamily: "var(--font-main)", fontWeight: 400, letterSpacing: 0 }} onClick={() => setEditing(!editing || manual)}>{editing || manual ? "Done" : "Edit"}</button></h2>
          <dl className="facts">
            {(editing || manual) && <div><dt>Name</dt><dd><input value={p.name} onChange={(e) => set({ name: e.target.value })} />{tag("name")}</dd></div>}
            <div><dt>Address</dt><dd>{editing || manual ? <input value={p.address} onChange={(e) => set({ address: e.target.value })} /> : p.address || "–"}{tag("address")}</dd></div>
            <div><dt>Area</dt><dd>
              {editing || manual ? (
                <>
                  <input value={p.district} onChange={(e) => set({ district: e.target.value })} placeholder="District" style={{ maxWidth: 180 }} />
                  <select value={p.state} onChange={(e) => set({ state: e.target.value })} style={{ maxWidth: 200 }}><option value="">State…</option>{MALAYSIAN_STATES.map((s) => <option key={s}>{s}</option>)}</select>
                </>
              ) : [p.district, p.state].filter(Boolean).join(", ") || "–"}{tag("district")}
            </dd></div>
            <div><dt>Type</dt><dd>
              <select className="chip" value={p.type} onChange={(e) => set({ type: e.target.value as BusinessType })}>{TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
              {p.cuisine && <span className="muted small">{p.cuisine}</span>}{tag("type")}
            </dd></div>
            <div><dt>Hours</dt><dd>{editing || manual ? <input value={p.openingHours} onChange={(e) => set({ openingHours: e.target.value })} placeholder="Mon–Sat 11:00–22:00, Sun closed" /> : p.openingHours || "–"}{tag("openingHours")}</dd></div>
            <div><dt>Prices</dt><dd>
              <select className="chip" value={p.priceLevel ?? 0} onChange={(e) => set({ priceLevel: Number(e.target.value) || null })}>
                <option value={0}>Not known</option>{[1, 2, 3, 4].map((n) => <option key={n} value={n}>{PRICE[n]}</option>)}
              </select>{tag("priceLevel")}
            </dd></div>
            <div><dt>Seats</dt><dd>
              <select className="chip" value={p.seats ?? 0} onChange={(e) => set({ seats: Number(e.target.value) || null })}>
                <option value={0}>Not known</option>{[...new Set([10, 20, 30, 40, 50, 60, 80, 100, 150, 200, ...(p.seats ? [p.seats] : [])])].sort((a, b) => a - b).map((n) => <option key={n} value={n}>{n}</option>)}
              </select>{tag("seats")}
            </dd></div>
            {p.rating != null && <div><dt>On Google</dt><dd>{p.rating.toFixed(1)}★ from {(p.reviews ?? 0).toLocaleString("en-MY")} reviews{tag("rating")}</dd></div>}
            <div><dt>Pork or lard</dt><dd>
              <select className="chip" value={p.servesPork == null ? "" : String(p.servesPork)} onChange={(e) => set({ servesPork: e.target.value === "" ? null : e.target.value === "true" })}>
                <option value="">Not sure</option><option value="true">Yes</option><option value="false">No</option>
              </select>{tag("servesPork")}
            </dd></div>
            <div><dt>Beer or wine</dt><dd>
              <select className="chip" value={p.servesAlcohol == null ? "" : String(p.servesAlcohol)} onChange={(e) => set({ servesAlcohol: e.target.value === "" ? null : e.target.value === "true" })}>
                <option value="">Not sure</option><option value="true">Yes</option><option value="false">No</option>
              </select>{tag("servesAlcohol")}
            </dd></div>
          </dl>

          <h2>Menu {tag("menuItems")}</h2>
          <p className="muted small" style={{ marginTop: -4 }}>Red means it can&apos;t stay as it is; yellow means check the recipe. Click a dish to remove it.</p>
          <div className="chips out">
            {menu.map((m, i) => (
              <button key={m.item + i} type="button" className={`chip${m.flag === "non-halal" ? " flag" : m.flag === "check" ? " warn" : ""}`} title={m.reason} onClick={() => set({ menuItems: p.menuItems.filter((x) => x.trim() !== m.item) })}>
                {m.item} <span className="x" aria-label="remove">×</span>
              </button>
            ))}
            <form onSubmit={(e) => { e.preventDefault(); if (dish.trim()) { set({ menuItems: [...p.menuItems, dish.trim()] }); setDish(""); } }} style={{ display: "flex" }}>
              <input value={dish} onChange={(e) => setDish(e.target.value)} placeholder="+ Add a dish" aria-label="Add a dish" style={{ minHeight: 34, padding: "4px 12px", borderRadius: 99, fontSize: 13.5, width: 150 }} />
            </form>
          </div>

          <h2>Only you know these</h2>
          <p className="muted small" style={{ marginTop: -4 }}>Rough numbers are fine. They stay in this browser.</p>
          <dl className="facts need">
            <div><dt>Sales a month</dt><dd>{numSel("monthlyRevenueRM")}{p.monthlyRevenueRM != null && <span className="muted small">{rm(p.monthlyRevenueRM * 12)} a year</span>}</dd></div>
            <div><dt>Costs a month</dt><dd>{numSel("monthlyExpensesRM")}<span className="muted small">rent, wages, food, bills</span></dd></div>
            <div><dt>Budget to go halal</dt><dd>{numSel("availableBudgetRM")}<span className="muted small">one-off</span></dd></div>
            <div><dt>Staff</dt><dd>
              <select className="chip" value={p.employees.length} onChange={(e) => setStaff(Number(e.target.value), Math.min(muslim, Number(e.target.value)))}>
                {Array.from({ length: 31 }, (_, n) => <option key={n} value={n}>{n === 0 ? "Not set" : `${n} people`}</option>)}
              </select>
              {p.employees.length > 0 && (
                <select className="chip" value={muslim} onChange={(e) => setStaff(p.employees.length, Number(e.target.value))}>
                  {Array.from({ length: p.employees.length + 1 }, (_, n) => <option key={n} value={n}>{n} Muslim</option>)}
                </select>
              )}
            </dd></div>
          </dl>

          <div className="pager">
            <span className="muted small" role="status">Saved automatically.</span>
            <Link className="btn" href="/viability">Is going halal worth it? <span className="arr">→</span></Link>
          </div>
        </>
      )}
    </>
  );
}
