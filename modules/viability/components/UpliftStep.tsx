"use client";

// Phase 3 UI: expected sales uplift. Scans the area (Google Places, OpenStreetMap as fallback), compares how busy
// nearby halal and non-halal places of the same food are, subtracts taste-change losses, then Gemini reviews
// the factors and the estimate. Census data (DOSM) gives the population context. OWNER: chow.

import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useStore } from "@/lib/store";
import { rm } from "@/lib/finance";
import type { ViabilityResult } from "@/lib/types";
import { deriveFacts, inputsFor } from "../business";
import { analyseUplift, buildAnalysisInput, classifyPlaces, offlineAnalysis, upliftFromAnalysis, type Analysis } from "../analysis";
import { CUISINE_GROUP_LABELS, DRIVER_LABELS, geocode, type CuisineGroup, type Place, scanArea, summarise, type AreaScan, type DriverType, type HalalStatus } from "../places";
import { APU_SNAPSHOT } from "../data/apu-snapshot";
import { AREAS, estimateUpliftFromLocation, getArea, guessArea } from "../uplift";
import { comparePeers, ownFood, estimateFromPeers, guessShopCuisine, priceLabel, TASTE_LOSS, timingFactor } from "../demand";
import { DRIVER_COLOR, HALAL_COLORS } from "../places";

const AreaMap = dynamic(() => import("./AreaMap"), { ssr: false, loading: () => <div className="map-placeholder">Loading map…</div> });

const STORE_KEY = "halal-platform:viability-area";

interface Saved {
  lat: number;
  lon: number;
  placeLabel: string;
  areaId: string | null;
  radiusM: number;
  scan: AreaScan | null;
  analysis: Analysis | null;
  group?: CuisineGroup | null;
}

const GROUP_QUERY: Record<CuisineGroup, string> = { chinese: "chinese", malay: "malay", indian: "indian", western: "western", cafe: "cafe", "japanese-korean": "japanese", "fast-food": "", other: "" };

const STATUS_LABEL: Record<HalalStatus, string> = { halal: "Halal", likely: "Likely halal", "not-halal": "Not halal", unknown: "Unknown" };
const pct = (x: number | null | undefined) => (x == null ? "–" : `${Math.round(x * 100)}%`);

export function UpliftStep({ draft, patch }: { draft: ViabilityResult; patch: (p: Partial<ViabilityResult>) => void }) {
  const { profile, ready } = useStore();
  const [s, setS] = useState<Saved>({ lat: NaN, lon: NaN, placeLabel: "", areaId: null, radiusM: 1500, scan: null, analysis: null });
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [filter, setFilter] = useState<HalalStatus | "all">("all");
  const started = useRef(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time load from browser storage
      if (raw) setS((p) => ({ ...p, ...JSON.parse(raw) }));
    } catch { /* ignore */ }
    setLoaded(true);
  }, []);
  const save = (next: Saved) => {
    setS(next);
    try { localStorage.setItem(STORE_KEY, JSON.stringify(next)); } catch { /* ignore */ }
  };

  const facts = deriveFacts(profile, inputsFor(profile, draft.inputs ?? null));
  const areaId = s.areaId ?? guessArea(profile.district, profile.state);
  const area = getArea(areaId) ?? AREAS[0];
  const sum = s.scan ? summarise(s.scan) : null;
  const formula = estimateUpliftFromLocation(facts, area, { halalPlacesNearby: sum ? sum.halal + sum.likely : null, allPlacesNearby: sum?.total ?? null }, null);
  const group: CuisineGroup = s.group ?? guessShopCuisine(profile);
  const peers = s.scan ? comparePeers(s.scan, group, facts.avgSpendRM) : null;
  const own = s.scan ? ownFood(s.scan, group) : null;
  const timing = timingFactor(profile.openingHours, s.scan, sum?.drivers ?? {});
  const peerEst = peers ? estimateFromPeers(facts, peers, group, formula, timing) : null;
  const main = peerEst ?? formula;
  const uplift = s.analysis && sum ? upliftFromAnalysis(main, s.analysis, area.label, sum.halalShare, sum.halal + sum.likely) : main;

  const key = JSON.stringify(uplift);
  const savedKey = JSON.stringify(draft.uplift);
  useEffect(() => {
    if (ready && key !== savedKey) patch({ uplift: JSON.parse(key) });
  }, [ready, key, savedKey, patch]);

  async function run(base: Saved) {
    setNote(null);
    try {
      setBusy("Looking at the food places, campuses, offices and mosques around you…");
      const g: CuisineGroup = base.group ?? guessShopCuisine(profile);
      let scan: AreaScan;
      try {
        scan = await scanArea(base.lat, base.lon, base.radiusM, GROUP_QUERY[g]);
        if (scan.source !== "google") setNote("Google Maps wasn't available, so this uses OpenStreetMap, which has no review counts. The estimate uses census data instead.");
      } catch {
        if (Math.abs(base.lat - 3.0553) < 0.01 && Math.abs(base.lon - 101.7006) < 0.01) {
          scan = APU_SNAPSHOT;
          setNote("Google Maps and OpenStreetMap were both unavailable, so this uses a saved scan of the area from 6 Dec 2026.");
        } else {
          setNote("The map services are busy right now. Try again in a minute.");
          setBusy(null);
          return;
        }
      }
      setBusy(`Gemini is checking which of ${scan.places.length} food places are halal…`);
      const c = await classifyPlaces(scan);
      scan = c.scan;
      const sm = summarise(scan);
      const f = estimateUpliftFromLocation(facts, area, { halalPlacesNearby: sm.halal + sm.likely, allPlacesNearby: sm.total }, null);
      const pc = comparePeers(scan, g, facts.avgSpendRM);
      const tf = timingFactor(profile.openingHours, scan, sm.drivers);
      const pe = pc ? estimateFromPeers(facts, pc, g, f, tf) : null;
      setBusy("Gemini is weighing it all up…");
      const input = buildAnalysisInput(profile, facts, area, scan, f, pc, pe, tf);
      const analysis = await analyseUplift(input, () => offlineAnalysis(profile, facts, area, scan, f, pe));
      if (analysis.by === "rules") setNote((n) => (n ? n + " " : "") + `Gemini wasn't available (${analysis.error ?? "unknown"}), so rule-based estimates are shown.`);
      save({ ...base, scan, analysis });
    } finally {
      setBusy(null);
    }
  }

  // Where the shop is: from the profile. Geocode the address only if the lookup didn't give a pin.
  const hasPin = profile.lat != null && profile.lon != null;
  const sameSpot = hasPin && Math.abs(s.lat - profile.lat!) < 1e-4 && Math.abs(s.lon - profile.lon!) < 1e-4;
  useEffect(() => {
    if (!ready || !loaded || started.current || busy) return;
    if (hasPin) {
      if (sameSpot && s.analysis) return;
      started.current = true;
      const base: Saved = { ...s, lat: profile.lat!, lon: profile.lon!, placeLabel: profile.address, areaId: guessArea(profile.district, profile.state), scan: null, analysis: null };
      // eslint-disable-next-line react-hooks/set-state-in-effect -- start the scan once the shop's location is known
      save(base);
      run(base);
    } else if (profile.address && !Number.isFinite(s.lat)) {
      started.current = true;
      geocode(profile.address + ", Malaysia").then((g) => {
        if (!g) { setNote("Couldn't place your address on the map. Find your shop on the profile page."); return; }
        const base: Saved = { ...s, lat: g.lat, lon: g.lon, placeLabel: profile.address, areaId: g.district ? guessArea(g.district, g.state ?? "") : null, scan: null, analysis: null };
        save(base);
        run(base);
      });
    }
  });

  if (ready && !hasPin && !profile.address) return <p className="todo out">Find your shop on <Link href="/profile">Your shop</Link> first. This step needs to know where it is.</p>;

  const a = s.analysis;
  const cr = uplift.extraCustomersRange!;
  const rr = uplift.extraRevenueRange!;
  const placesShown = s.scan?.places.filter((p) => filter === "all" || p.halal === filter) ?? [];
  const km = (s.radiusM / 1000).toString();
  const food = CUISINE_GROUP_LABELS[group].toLowerCase();

  const settings = (
    <div className="row" style={{ marginTop: 12 }}>
      <select className="chip" aria-label="Your kind of food" value={group} onChange={(e) => save({ ...s, group: e.target.value as CuisineGroup, analysis: null })}>
        {(Object.keys(CUISINE_GROUP_LABELS) as CuisineGroup[]).filter((k) => k !== "fast-food").map((k) => <option key={k} value={k}>{CUISINE_GROUP_LABELS[k]} food</option>)}
      </select>
      <select className="chip" aria-label="Search radius" value={s.radiusM} onChange={(e) => save({ ...s, radiusM: Number(e.target.value), scan: null, analysis: null })}>
        <option value={1000}>Within 1 km</option><option value={1500}>Within 1.5 km</option><option value={2500}>Within 2.5 km</option>
      </select>
      <select className="chip" aria-label="Census area" value={areaId} onChange={(e) => save({ ...s, areaId: e.target.value, analysis: null })}>
        <optgroup label="Klang Valley seats">{AREAS.filter((x) => x.kind === "seat").map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</optgroup>
        <optgroup label="Districts">{AREAS.filter((x) => x.kind === "district").map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</optgroup>
      </select>
      <button className="btn ghost small" type="button" disabled={!!busy || !Number.isFinite(s.lat)} onClick={() => run(s)}>{s.analysis ? "Run again" : "Run"}</button>
    </div>
  );

  if (!s.scan || !sum || !a)
    return (
      <>
        {settings}
        {busy ? <p className="status" role="status">{busy} This takes about 30 seconds.</p> : <p className="muted out">Press Run to look at the area around your shop.</p>}
        {note && <p className="todo">{note}</p>}
      </>
    );

  return (
    <>
      {settings}
      {busy && <p className="status" role="status">{busy}</p>}
      {note && <p className="todo">{note}</p>}

      <div className={`hero${rr.likely < 0 ? " bad" : rr.likely === 0 ? " maybe" : ""}`}>
        <p className="eyebrow">{rr.likely < 0 ? "Sales lost a month, once certified" : "Extra sales a month, once certified"}</p>
        <div className="big">{rm(rr.likely)}<small> /mo</small></div>
        <p className="muted small" style={{ marginBottom: 12 }}>Likely between {rm(rr.low)} and {rm(rr.high)}</p>
        <p>{a.summary}</p>
      </div>
      <div className="tiles">
        <div className="tile"><span className="k">{cr.likely < 0 ? "Customers lost" : "New customers"}</span><span className="v">{Math.round(cr.likely).toLocaleString("en-MY")}/mo</span><span className="s">{Math.round(cr.low).toLocaleString("en-MY")} to {Math.round(cr.high).toLocaleString("en-MY")}</span></div>
        {peers && <div className="tile"><span className="k">Halal shops like yours are</span><span className={`v${peers.ratio < 1 ? " bad" : ""}`}>×{peers.ratio.toFixed(1)} as busy</span><span className="s">as non-halal ones nearby</span></div>}
        <div className="tile"><span className="k">Halal food places within {km} km</span><span className="v">{sum.halal + sum.likely} of {sum.total}</span><span className="s">{pct(area.muslimShare)} of residents are Muslim</span></div>
        <div className="tile"><span className="k">Confidence</span><span className="v" style={{ textTransform: "capitalize" }}>{uplift.confidence}</span><span className="s">{a.by === "gemini" ? "checked by Gemini" : "rule-based"}</span></div>
      </div>
      {own?.gap && s.scan.source === "google" && (
        <p className="todo">Almost no halal {food} food nearby ({own.halal} halal, {own.nonHalal} not). That&apos;s an open market, but there&apos;s no local proof yet that people want it. A survey is the best way to check.</p>
      )}

      <div className="fold">
        <details>
          <summary>Map <span className="muted">{sum.total} food places, {s.scan.drivers.length} crowd sources</span></summary>
          <div className="body">
            <div className="map-wrap"><AreaMap scan={s.scan} shopName={profile.name} /></div>
            <ul className="legend" aria-label="Map legend">
              {(Object.keys(HALAL_COLORS) as HalalStatus[]).map((k) => <li key={k}><span className="dot" style={{ background: HALAL_COLORS[k] }} />{STATUS_LABEL[k]}</li>)}
              <li><span className="dot" style={{ background: DRIVER_COLOR }} />Campus, office, mosque…</li>
              <li><span className="dot" style={{ background: "#1e201d" }} />Your shop</li>
            </ul>
            <p className="muted small">{s.scan.source === "google" ? `Google Maps, ${new Date(s.scan.fetchedAt).toLocaleDateString("en-MY")}. Popular places come first, so small stalls may be missing.` : "OpenStreetMap, which misses many small stalls."}</p>
          </div>
        </details>

        {peers && (
          <details>
            <summary>How busy halal shops are <span className="muted">×{peers.ratio.toFixed(1)}</span></summary>
            <div className="body">
              <p className="muted small" style={{ marginTop: 0 }}>
                Halal against non-halal places of the same food within {km} km{peers.priceMatched === "same" ? `, at your prices (${priceLabel(peers.priceLevel)})` : peers.priceMatched === "near" ? `, near your prices (${priceLabel(peers.priceLevel)})` : ""}. Google review counts stand in for customers. Chains left out.
              </p>
              <div className="table-wrap"><table>
                <thead><tr><th>Food</th><th className="num">Halal</th><th className="num">Reviews</th><th className="num">Not halal</th><th className="num">Reviews</th><th className="num">Halal is</th></tr></thead>
                <tbody>
                  {peers.groups.map((g) => (
                    <tr key={g.group}>
                      <td>{CUISINE_GROUP_LABELS[g.group]}{g.group === group && <span className="pill ok" style={{ marginLeft: 8 }}>yours</span>}</td>
                      <td className="num">{g.halal.n}</td><td className="num">{Math.round(g.halal.median).toLocaleString("en-MY")}</td>
                      <td className="num">{g.nonHalal.n}</td><td className="num">{Math.round(g.nonHalal.median).toLocaleString("en-MY")}</td>
                      <td className="num"><strong>×{g.ratio.toFixed(2)}</strong></td>
                    </tr>
                  ))}
                </tbody>
              </table></div>
              <p className="muted small">Average ×{peers.rawRatio.toFixed(2)}; we use ×{peers.ratio.toFixed(2)} because the evidence is {Math.round(peers.evidence * 100)}% strong. ×1 means equally busy.</p>
              <div className="grid out">
                <PeerCard title={`Halal (${peers.halal.n})`} places={peers.halal.places} />
                <PeerCard title={`Not halal (${peers.nonHalal.n})`} places={peers.nonHalal.places} />
              </div>
            </div>
          </details>
        )}

        {timing.placesWithHours > 0 && (
          <details>
            <summary>When people eat here <span className="muted">×{timing.factor.toFixed(2)}</span></summary>
            <div className="body">
              <p style={{ marginTop: 0 }}>{timing.note}.</p>
              <div className="table-wrap"><table>
                <thead><tr><th>Meal</th><th>Halal demand</th><th>Non-halal demand</th><th>You</th></tr></thead>
                <tbody>
                  {timing.slots.map((sl) => (
                    <tr key={sl.id}>
                      <th>{sl.label}</th>
                      <td><span style={{ display: "flex", alignItems: "center", gap: 8 }}><span className="bar" style={{ width: `${Math.round(sl.halal * 200)}px`, background: HALAL_COLORS.halal }} />{Math.round(sl.halal * 100)}%</span></td>
                      <td><span style={{ display: "flex", alignItems: "center", gap: 8 }}><span className="bar" style={{ width: `${Math.round(sl.nonHalal * 200)}px`, background: HALAL_COLORS["not-halal"] }} />{Math.round(sl.nonHalal * 100)}%</span></td>
                      <td>{sl.you == null ? "–" : sl.you ? "Open" : <span className="muted">Closed</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table></div>
              <p className="muted small">From the opening hours of {timing.placesWithHours} nearby shops, weighted by how busy they are. {timing.crowd.map((c) => (c.count ? `${c.count} ${DRIVER_LABELS[c.what as DriverType]?.toLowerCase() ?? c.what} bring ${c.when}` : `${c.what} bring ${c.when}`)).join("; ")}.</p>
            </div>
          </details>
        )}

        <details>
          <summary>What matters here <span className="muted">{a.factors.length} factors</span></summary>
          <div className="body table-wrap">
            <table className="factors">
              <tbody>
                {a.factors.map((f) => (
                  <tr key={f.name}>
                    <td><strong>{f.name}</strong><br /><span className="muted small">{f.data}</span></td>
                    <td className="nowrap">{f.effect === "raises" ? "▲ Raises" : f.effect === "lowers" ? "▼ Lowers" : "● Neutral"}<br /><span className="muted small">{f.strength}</span></td>
                    <td className="muted small">{f.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {a.cuisineGap && <p className="small"><strong>Food gap:</strong> {a.cuisineGap}</p>}
          </div>
        </details>

        <details>
          <summary>How we got the number</summary>
          <div className="body">
            {peerEst && (
              <div className="table-wrap"><table>
                <tbody>{peerEst.steps!.map((st) => <tr key={st.label}><th>{st.label}</th><td className="num">{st.value}</td><td className="muted small">{st.note}</td></tr>)}</tbody>
              </table></div>
            )}
            <p className="muted small">Customers lost to the taste change, for {CUISINE_GROUP_LABELS[group]} food: {Math.round(TASTE_LOSS[group].low * 100)}–{Math.round(TASTE_LOSS[group].high * 100)}% (assumption).{a.by === "gemini" ? " Gemini then adjusted this." : ""}</p>
            <h3 className="out">Reasoning</h3><ul>{a.reasoning.map((x) => <li key={x}>{x}</li>)}</ul>
            <h3>Assumptions</h3><ul>{a.assumptions.map((x) => <li key={x}>{x}</li>)}</ul>
          </div>
        </details>

        <details>
          <summary>Opportunities and risks</summary>
          <div className="body grid">
            <div><h3>Opportunities</h3><ul>{a.opportunities.map((x) => <li key={x}>{x}</li>)}</ul></div>
            <div><h3>Risks</h3><ul>{a.risks.map((x) => <li key={x}>{x}</li>)}</ul></div>
            <div><h3>Find out next</h3><ul>{a.dataToCollect.map((x) => <li key={x}>{x}</li>)}</ul></div>
          </div>
        </details>

        <details>
          <summary>Every food place <span className="muted">{sum.total}</span></summary>
          <div className="body">
            <div className="chips" role="group" aria-label="Filter places">
              {(["all", "halal", "likely", "not-halal", "unknown"] as const).map((k) => (
                <button key={k} type="button" className={`chip${filter === k ? " on" : ""}`} onClick={() => { setFilter(k); setShowAll(false); }}>
                  {k === "all" ? `All ${sum.total}` : `${STATUS_LABEL[k]} ${k === "halal" ? sum.halal : k === "likely" ? sum.likely : k === "not-halal" ? sum.notHalal : sum.unknown}`}
                </button>
              ))}
            </div>
            <div className="table-wrap out"><table>
              <thead><tr><th>Place</th><th className="num">Reviews</th><th className="num">Distance</th><th>Halal</th></tr></thead>
              <tbody>
                {(showAll ? placesShown : placesShown.slice(0, 12)).map((p) => (
                  <tr key={p.id} title={p.halalReason}><td>{p.name}<br /><span className="muted small">{p.cuisine || "–"}{p.rating ? ` · ${p.rating.toFixed(1)}★` : ""}</span></td><td className="num">{p.reviews != null ? p.reviews.toLocaleString("en-MY") : "–"}</td><td className="num">{p.distanceM < 1000 ? `${p.distanceM} m` : `${(p.distanceM / 1000).toFixed(1)} km`}</td><td><span className="pill"><span className="dot" style={{ background: HALAL_COLORS[p.halal] }} />{STATUS_LABEL[p.halal]}</span></td></tr>
                ))}
              </tbody>
            </table></div>
            {placesShown.length > 12 && <button type="button" className="link small out" onClick={() => setShowAll(!showAll)}>{showAll ? "Show fewer" : `Show all ${placesShown.length}`}</button>}
          </div>
        </details>

        <details>
          <summary>Census check and sources</summary>
          <div className="body">
            <div className="table-wrap"><table><tbody>{formula.steps!.map((st) => <tr key={st.label}><th>{st.label}</th><td className="num">{st.value}</td><td className="muted small">{st.note}</td></tr>)}</tbody></table></div>
            <p className="muted small">
              {area.population.toLocaleString("en-MY")} residents in {area.label}, {pct(area.muslimShare)} Muslim. Sources: <a href="https://open.dosm.gov.my/data-catalogue/population_district" target="_blank" rel="noreferrer">DOSM district population 2026</a>, <a href="https://open.dosm.gov.my/dashboard/kawasanku" target="_blank" rel="noreferrer">DOSM Kawasanku</a>, Google Maps, <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a>. Halal status of places is an estimate, not a JAKIM check.
            </p>
          </div>
        </details>
      </div>
    </>
  );
}

function PeerCard({ title, places }: { title: string; places: Place[] }) {
  return (
    <div className="card">
      <h3>{title}</h3>
      <table>
        <thead><tr><th>Place</th><th className="num">Reviews</th><th className="num">Rating</th></tr></thead>
        <tbody>
          {places.slice(0, 8).map((p) => (
            <tr key={p.id}><td>{p.name}<br /><span className="muted small">{p.cuisine} · {p.distanceM < 1000 ? `${p.distanceM} m` : `${(p.distanceM / 1000).toFixed(1)} km`}{p.price ? ` · ${p.price}` : ""}</span></td><td className="num">{(p.reviews ?? 0).toLocaleString("en-MY")}</td><td className="num">{p.rating ? `${p.rating.toFixed(1)}★` : "–"}</td></tr>
          ))}
        </tbody>
      </table>
      {places.length > 8 && <p className="muted small">and {places.length - 8} more</p>}
    </div>
  );
}
