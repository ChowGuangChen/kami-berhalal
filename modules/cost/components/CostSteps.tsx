"use client";

// "Cost to go halal" screens. The logic (Gemini document reading, the JAKIM gap check, fix options and the
// budget optimiser) is the teammate's Kami Ber-Halal app, under modules/cost/lib and modules/cost/server.
// These screens rebuild their pages in this site's design and fill them from "Your shop".

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useStore } from "@/lib/store";
import { rm } from "@/lib/finance";
import type { AssessmentCheckpoint, AssessmentStage } from "../lib/assessment-checkpoint";
import { canPlan, categories, isCosted, schemeIds, schemeLabels, statuses, type Action, type Finding, type Profile, type ResearchResult } from "../lib/domain";
import { fields, intakeByteLimit, intakeFileLimit, intakeMimeTypes, type IntakeField, type IntakeResult } from "../lib/document-intake";
import type { Listing, ListingKind } from "../lib/listing-types";
import { verificationLinks } from "../lib/listing-types";
import {
  actionGaps,
  budgetFor,
  mergeIntake,
  planFor,
  profileFromShop,
  resetCost,
  setCost,
  useCost,
  loadSampleCafe,
  withQuotes,
  type CostState,
  type Plan,
  type Quote,
} from "../state";

// ---------- small helpers ----------

async function api<T>(body: unknown, signal?: AbortSignal): Promise<T> {
  let res: Response;
  try {
    res = await fetch("/api/cost/ai", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal });
  } catch (e) {
    if (signal?.aborted) throw e;
    throw new Error("Could not reach the server. Check your connection and try again.");
  }
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) throw new Error(data?.error || "The server did not answer. Try again.");
  return data as T;
}
const msg = (e: unknown) => (e instanceof Error ? e.message : String(e));
const perMonth = (a: { upfront: number | null; monthly: number | null }) =>
  a.upfront === null ? "Quote needed" : rm(a.upfront) + (a.monthly ? ` + ${rm(a.monthly)}/mo` : "");

const STATUS_SHORT: Record<Finding["status"], string> = {
  satisfied: "Looks fine",
  action: "Needs a fix",
  missing: "No info yet",
  verify: "Check with JAKIM",
  na: "Doesn't apply",
};
const STATUS_PILL: Record<Finding["status"], string> = { satisfied: "ok", action: "non-halal", missing: "check", verify: "check", na: "" };

function SampleNote() {
  const s = useCost();
  if (!s.sample) return null;
  return (
    <div className="todo">
      You are looking at <b>Kopi Kita Café</b>, a made-up sample. Its costs are illustrative and do not go into “Is it worth it?”.{" "}
      <button className="link" onClick={resetCost}>Use my shop instead</button>
    </div>
  );
}

function Err({ text }: { text: string }) {
  return text ? <p className="todo" role="alert">{text}</p> : null;
}

function Needs({ children }: { children: ReactNode }) {
  return <p className="todo">{children}</p>;
}

// ---------- 1. Your papers ----------

type FileEntry = { id: number; file: File };

function readFile(file: File) {
  return new Promise<{ name: string; mime: string; data: string }>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve({ name: file.name, mime: file.type, data: String(r.result).split(",")[1] || "" });
    r.onerror = () => reject(new Error(`Could not open ${file.name}.`));
    r.readAsDataURL(file);
  });
}

function Papers() {
  const router = useRouter();
  const { profile } = useStore();
  const s = useCost();
  const [files, setFiles] = useState<FileEntry[]>([]);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [drag, setDrag] = useState(false);
  const nextId = useRef(0);
  const req = useRef<AbortController | null>(null);
  useEffect(() => () => req.current?.abort(), []);
  const bytes = files.reduce((n, f) => n + f.file.size, 0);

  function pick(list: FileList | null) {
    if (!list?.length || busy) return;
    setError("");
    const incoming = [...list].filter((f) => !files.some((e) => e.file.name === f.name && e.file.size === f.size));
    if (incoming.some((f) => !f.size || !intakeMimeTypes.some((t) => t === f.type))) return setError("Use PDF, JPEG, PNG or WebP files.");
    if (files.length + incoming.length > intakeFileLimit || bytes + incoming.reduce((n, f) => n + f.size, 0) > intakeByteLimit)
      return setError("Up to 12 files, 6 MB in total.");
    setFiles([...files, ...incoming.map((file) => ({ id: ++nextId.current, file }))]);
    setConsent(false);
  }

  async function read() {
    const c = new AbortController();
    req.current = c;
    setBusy(true);
    setError("");
    try {
      const payload = await Promise.all(files.map((f) => readFile(f.file)));
      const result = await api<IntakeResult>({ operation: "intake", files: payload, consent: true, language: "en", sample: false }, c.signal);
      if (c.signal.aborted) return;
      const base = s.sample || !s.draft ? profileFromShop(profile) : s.draft;
      setCost({ sample: false, intake: result, draft: mergeIntake(base, result) });
      setFiles([]);
      router.push("/cost/details");
    } catch (e) {
      if (!c.signal.aborted) setError(msg(e));
    } finally {
      if (!c.signal.aborted) setBusy(false);
    }
  }

  return (
    <>
      <SampleNote />
      <label
        className={`drop${drag ? " on" : ""}`}
        onDragOver={(e) => {
          e.preventDefault();
          if (!busy) setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          pick(e.dataTransfer.files);
        }}
      >
        <b>Choose files or drop them here</b>
        <span className="muted small">SSM and licences, menus and recipes, supplier invoices, staff and training records, kitchen photos. PDF or images, up to 12 files and 6 MB.</span>
        <input type="file" multiple accept={intakeMimeTypes.join(",")} disabled={busy} onChange={(e) => { pick(e.target.files); e.target.value = ""; }} />
      </label>
      {files.length > 0 && (
        <ul className="files">
          {files.map(({ id, file }) => (
            <li key={id}>
              <span>{file.name}</span>
              <span className="muted small">{busy ? "Reading…" : `${Math.ceil(file.size / 1024)} KB`}</span>
              <button className="link" disabled={busy} onClick={() => setFiles(files.filter((f) => f.id !== id))}>Remove</button>
            </li>
          ))}
        </ul>
      )}
      <Err text={error} />
      {files.length > 0 && (
        <>
          <label className="check">
            <input type="checkbox" checked={consent} disabled={busy} onChange={() => setConsent(!consent)} />
            <span>Send these files to Google Gemini to read. <span className="muted">Cover IC numbers and other personal details first.</span></span>
          </label>
          <div className="row">
            <button className="btn" disabled={!consent || busy} onClick={() => void read()}>
              {busy ? "Gemini is reading your files…" : error ? "Try again" : "Read my papers"}
            </button>
          </div>
        </>
      )}
      {s.intake && !s.sample && (
        <p className="muted small">Last read: {s.intake.documents.length} sections found. <Link href="/cost/details">See what we found</Link></p>
      )}
      <div className="row">
        <Link className="btn ghost" href="/cost/details">{files.length ? "Skip the papers" : "No papers, use Your shop"} <span className="arr">→</span></Link>
        {!s.sample && <button className="link" onClick={() => { loadSampleCafe(); router.push("/cost/gaps"); }}>Or try the sample café</button>}
      </div>
    </>
  );
}

// ---------- 2. Check details ----------

const LABELS: Record<IntakeField, string> = {
  name: "Shop name", type: "Type", location: "Town", state: "State", duration: "Time in business", outlets: "Outlets",
  employees: "Staff", ssm: "SSM registration", licence: "Business licence", premises: "Food premises registration",
  certificate: "Halal certificate", muslimCount: "Muslim staff", shifts: "Shifts", training: "Food handler training",
  typhoid: "Typhoid jab", halalTraining: "Halal training", personnel: "Who handles halal", prep: "Prep areas",
  storage: "Storage", equipment: "Cooking equipment", cleaning: "Cleaning", handling: "Ingredient handling",
  waste: "Waste", pest: "Pest control", procedures: "Written procedures", observations: "Other notes",
};
const MAIN: IntakeField[] = ["name", "type", "location", "state", "employees", "muslimCount"];
// Quick answers for owners with no papers to upload. The check needs these to tell a real gap from missing information.
const QUICK: [IntakeField, string, string[]][] = [
  ["ssm", "Registered with SSM?", ["Yes", "No"]],
  ["licence", "Council business licence?", ["Yes", "No"]],
  ["certificate", "Halal certificate now?", ["No", "Applied", "Yes"]],
  ["training", "Food handler course (staff)", ["All staff", "Some staff", "None"]],
  ["typhoid", "Typhoid jab (staff)", ["All staff", "Some staff", "None"]],
  ["halalTraining", "Halal awareness course", ["Someone has done it", "No one yet"]],
  ["equipment", "Pots, pans and utensils", ["Used for pork or non-halal before", "Only ever used for halal food"]],
  ["storage", "Fridge and storage", ["Shared with non-halal items", "Halal only"]],
  ["handling", "Supplier halal certificates", ["Have them for most items", "Have some", "Don't have them"]],
  ["procedures", "Written cleaning or halal procedures", ["Yes, written down", "No, done by habit"]],
];
const INGREDIENT_COLS = [["menu", "Dish"], ["ingredient", "Ingredient"], ["brand", "Brand"], ["supplier", "Supplier"]] as const;

function Details() {
  const router = useRouter();
  const { profile, ready } = useStore();
  const s = useCost();
  const start = s.draft ?? profileFromShop(profile);
  const [d, setD] = useState<Profile>(start);
  const [edited, setEdited] = useState<Partial<Record<IntakeField, boolean>>>({});
  // Fill in once the stores have loaded from this browser.
  const seeded = useRef(false);
  useEffect(() => {
    if (!ready || seeded.current) return;
    seeded.current = true;
    setD(s.draft ?? profileFromShop(profile));
  }, [ready, s.draft, profile]);

  const set = (k: IntakeField, v: string | number | null) => {
    setEdited((e) => ({ ...e, [k]: true }));
    setD((o) => ({ ...o, [k]: v }));
  };
  const source = (k: IntakeField) => (!edited[k] ? s.intake?.evidence[k]?.join(", ") : undefined);
  const field = (k: IntakeField) => {
    const num = k === "employees" || k === "outlets";
    const src = source(k);
    return (
      <div key={k}>
        <dt>{LABELS[k]}</dt>
        <dd>
          <input
            type={num ? "number" : "text"}
            min={num ? 0 : undefined}
            value={d[k] ?? ""}
            disabled={s.sample}
            placeholder="Not sure"
            onChange={(e) => set(k, num ? (e.target.value === "" ? null : e.target.valueAsNumber) : e.target.value)}
          />
          {src && <span className="src gemini" title={src}>papers</span>}
        </dd>
      </div>
    );
  };
  const quick = (k: IntakeField, label: string, opts: string[]) => {
    const v = String(d[k] ?? "");
    const src = source(k);
    return (
      <div key={k}>
        <dt>{label}</dt>
        <dd>
          <span className="chips">
            {opts.map((o) => (
              <button key={o} className={`chip${v === o ? " on" : ""}`} disabled={s.sample} onClick={() => set(k, v === o ? "" : o)}>{o}</button>
            ))}
            {v && !opts.includes(v) && <span className="chip on" title={src}>{v.length > 60 ? v.slice(0, 60) + "…" : v}</span>}
          </span>
          {src && <span className="src gemini" title={src}>papers</span>}
        </dd>
      </div>
    );
  };
  const QUICK_KEYS = QUICK.map(([k]) => k);
  const rest = fields.filter((k) => !MAIN.includes(k) && !QUICK_KEYS.includes(k));
  const filled = rest.filter((k) => d[k] !== "" && d[k] !== null).length;

  function confirm() {
    if (s.sample) return router.push("/cost/gaps");
    const refs = { ...d.evidenceReferences };
    for (const k of fields) if (edited[k]) delete refs[k];
    const next: Profile = {
      ...d,
      evidenceReferences: refs,
      ingredients: d.ingredients.filter((r) => [r.menu, r.ingredient, r.brand, r.supplier].some((v) => v.trim())),
      confirmed: true,
    };
    const changed = JSON.stringify({ ...s.draft, confirmed: true }) !== JSON.stringify(next);
    setCost(changed ? { draft: next, result: { findings: [], actions: [], sources: [], notice: "" }, checkpoint: {}, choices: {}, quotes: {}, done: [] } : { draft: next });
    router.push("/cost/gaps");
  }

  return (
    <>
      <SampleNote />
      {d.fictional && <p className="todo">Gemini thinks these papers are a sample. Sample papers can&apos;t prove anything to JAKIM.</p>}
      {!!s.intake?.flags.length && !s.sample && (
        <div className="fold">
          <details open>
            <summary>Check these <span className="muted">{s.intake.flags.length}</span></summary>
            <div className="body">
              <ul className="plain">
                {s.intake.flags.map((f, i) => (
                  <li key={i}>
                    <span className={`pill ${f.kind === "conflict" ? "non-halal" : "check"}`}>{f.kind === "conflict" ? "Papers disagree" : "Not in papers"}</span>{" "}
                    {f.field ? `${LABELS[f.field]} is different between papers.` : f.detail}
                    {f.candidates?.length && f.field ? (
                      <span className="chips" style={{ marginTop: 6 }}>
                        {f.candidates.map((c) => (
                          <button key={c.value} className={`chip${String(d[f.field!]) === c.value ? " on" : ""}`} title={c.files.join(", ")} onClick={() => set(f.field!, f.field === "employees" || f.field === "outlets" ? Number(c.value) : c.value)}>
                            {c.value}
                          </button>
                        ))}
                      </span>
                    ) : f.files.length ? <span className="muted small"> {f.files.join(", ")}</span> : null}
                  </li>
                ))}
              </ul>
            </div>
          </details>
        </div>
      )}
      <dl className="facts" style={{ marginTop: 20 }}>{MAIN.map(field)}</dl>
      <p className="small" style={{ marginTop: 24 }}><b>Quick questions.</b> <span className="muted">Tap what fits. Skip any you&apos;re not sure about.</span></p>
      <dl className="facts quick">{QUICK.map(([k, l, o]) => quick(k, l, o))}</dl>
      <p className="muted small">Filled from <Link href="/profile">Your shop</Link>{s.intake && !s.sample ? " and your papers" : ""}. Leave anything you don&apos;t know blank.</p>

      <div className="fold">
        <details>
          <summary>Kitchen and records <span className="muted">{filled} of {rest.length} filled</span></summary>
          <div className="body"><dl className="facts">{rest.map(field)}</dl></div>
        </details>
        <details>
          <summary>Which halal scheme <span className="muted">{(d.schemes ?? []).map((x) => schemeLabels[x][0]).join(", ") || "Not sure"}</span></summary>
          <div className="body">
            <div className="chips">
              {schemeIds.map((id) => {
                const on = d.schemes?.includes(id) ?? false;
                return (
                  <button key={id} className={`chip${on ? " on" : ""}`} disabled={s.sample} onClick={() => setD((o) => ({ ...o, schemes: schemeIds.filter((x) => (x === id ? !on : o.schemes?.includes(x))) }))}>
                    {schemeLabels[id][0]}
                  </button>
                );
              })}
            </div>
            <p className="muted small">Restaurants, cafés and stalls usually apply as food premises.</p>
          </div>
        </details>
        <details>
          <summary>Dishes and ingredients <span className="muted">{d.ingredients.length} rows</span></summary>
          <div className="body table-wrap">
            {d.ingredients.length > 0 && (
              <table className="edit">
                <thead><tr>{INGREDIENT_COLS.map(([, l]) => <th key={l}>{l}</th>)}{!s.sample && <th />}</tr></thead>
                <tbody>
                  {d.ingredients.map((r, i) => (
                    <tr key={i}>
                      {INGREDIENT_COLS.map(([k, l]) => (
                        <td key={k}>
                          <input aria-label={`${l} ${i + 1}`} value={r[k]} disabled={s.sample} onChange={(e) => setD((o) => ({ ...o, ingredients: o.ingredients.map((x, j) => (j === i ? { ...x, [k]: e.target.value, evidence: "You" } : x)) }))} />
                        </td>
                      ))}
                      {!s.sample && <td><button className="link" onClick={() => setD((o) => ({ ...o, ingredients: o.ingredients.filter((_, j) => j !== i) }))}>Remove</button></td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {!s.sample && (
              <button className="btn ghost small" style={{ marginTop: 10 }} onClick={() => setD((o) => ({ ...o, ingredients: [...o.ingredients, { menu: "", ingredient: "", brand: "", supplier: "", evidence: "You", expiry: "", status: "Unverified" }] }))}>
                Add a row
              </button>
            )}
            <p className="muted small">Brands and suppliers help the check say which ones need a halal certificate.</p>
          </div>
        </details>
        {!!s.intake?.documents.length && !s.sample && (
          <details>
            <summary>What Gemini read <span className="muted">{s.intake.documents.length} sections</span></summary>
            <div className="body">
              <ul className="plain">
                {s.intake.documents.map((doc, i) => (
                  <li key={i}><b>{doc.title || doc.kind.replace(/_/g, " ")}</b> <span className="muted small">{doc.name}</span>{doc.summary && <><br /><span className="small">{doc.summary}</span></>}</li>
                ))}
              </ul>
            </div>
          </details>
        )}
      </div>
      <div className="row">
        <button className="btn" onClick={confirm}>{s.sample ? "See the sample's gaps" : "These are right, check my shop"} <span className="arr">→</span></button>
        {!s.sample && s.draft && <button className="link" onClick={() => { setD(profileFromShop(profile)); setEdited({}); }}>Start again from Your shop</button>}
      </div>
    </>
  );
}

// ---------- 3. What's missing ----------

const GROUPS = [
  ["Ingredients and suppliers", [1, 2]],
  ["Staff and training", [3, 4]],
  ["Kitchen", [5]],
  ["Business papers", [0, 6]],
  ["Halal controls", [7, 8]],
] as const;
const ORDER = ["action", "missing", "verify", "satisfied", "na"] as const;

function RunCheck() {
  const s = useCost();
  const [running, setRunning] = useState<AssessmentStage | null>(null);
  const ctrl = useRef<AbortController | null>(null);
  useEffect(() => () => ctrl.current?.abort(), []);
  const profile = s.draft!;
  const failed = s.checkpoint.failure?.stage;
  const cp = (c: AssessmentCheckpoint) => setCost({ checkpoint: c });

  async function run(kind: "full" | "resume" | "evidence") {
    const c = new AbortController();
    ctrl.current = c;
    let state: AssessmentCheckpoint = kind === "resume" ? { ...s.checkpoint, failure: undefined } : {};
    cp(state);
    let stage: AssessmentStage = "research";
    try {
      let pending = state.draft;
      if (!pending) {
        let research = state.research;
        if (!research) {
          if (kind === "evidence") research = { research: "", sources: [], notice: "Checked your details only. The official rules still need checking." };
          else {
            setRunning("research");
            research = await api<ResearchResult>({ operation: "research", profile, language: "en" }, c.signal);
          }
          if (c.signal.aborted) return;
          state = { research };
          cp(state);
        }
        stage = "assess";
        setRunning("assess");
        const done = [
          ...s.result.actions.filter((a) => s.done.includes(a.id)).map((a) => a.title),
          ...s.result.findings.filter((f) => s.done.includes("review:" + f.id) || s.done.includes("defer:" + f.id)).map((f) => f.next),
        ];
        const r = await api<{ findings: Finding[] }>({ operation: "assess", profile, language: "en", research: research.research, sources: research.sources, completed: done }, c.signal);
        if (c.signal.aborted) return;
        pending = { findings: r.findings, actions: [], sources: research.sources, notice: research.notice, retrievals: research.retrievals };
        state = { ...state, draft: pending };
        cp(state);
        setCost({ result: pending, choices: {}, quotes: {} });
      }
      if (pending.findings.some((f) => f.status === "action")) {
        stage = "alternatives";
        setRunning("alternatives");
        const r = await api<{ actions: Action[] }>({ operation: "alternatives", profile, language: "en", findings: pending.findings, sources: pending.sources }, c.signal);
        if (c.signal.aborted) return;
        setCost({ result: { ...pending, actions: r.actions } });
      }
      cp({});
    } catch (e) {
      if (c.signal.aborted) return;
      const pre = stage === "research" ? "Couldn't load the JAKIM requirements." : stage === "assess" ? "The check stopped." : "Couldn't price the fixes. Your gaps are saved.";
      cp({ ...state, failure: { stage, message: `${pre} ${msg(e)}` } });
    } finally {
      if (!c.signal.aborted) setRunning(null);
    }
  }

  const resume = !!(s.checkpoint.failure || s.checkpoint.research || s.checkpoint.draft);
  const has = s.result.findings.length > 0;
  const stages = [
    ["research", "Load the JAKIM requirements", !!s.checkpoint.research],
    ["assess", "Compare with your shop", !!s.checkpoint.draft],
    ["alternatives", "Find and price fixes", false],
  ] as const;

  return (
    <>
      <div className="row">
        <button className={has ? "btn ghost small" : "btn"} disabled={!!running} onClick={() => void run(resume ? "resume" : "full")}>
          {running ? "Checking…" : resume ? "Try again" : has ? "Check again" : "Check my shop"}
        </button>
        {!has && !running && <span className="muted small">Takes under a minute. It checks your details against the built-in JAKIM requirements.</span>}
      </div>
      {(running || failed) && (
        <ol className="stages">
          {stages.map(([id, label, done]) => (
            <li key={id} className={running === id ? "on" : done ? "done" : failed === id ? "bad" : ""}>
              {label} <span className="muted small">{failed === id ? "stopped" : done ? "done" : running === id ? "working…" : ""}</span>
            </li>
          ))}
        </ol>
      )}
      <Err text={s.checkpoint.failure?.message ?? ""} />
      {failed === "research" && <button className="link" disabled={!!running} onClick={() => void run("evidence")}>Check my details without the official rules</button>}
    </>
  );
}

function Gaps() {
  const s = useCost();
  const { profile } = useStore();
  const [filter, setFilter] = useState<Finding["status"] | null>(null);
  const [group, setGroup] = useState<number | null>(null);
  const f = s.result.findings;
  const actions = useMemo(() => withQuotes(s.result.actions, s.quotes), [s.result.actions, s.quotes]);
  const plan = useMemo(() => planFor(s, budgetFor(s, profile)), [s, profile]);
  const count = (st: Finding["status"]) => f.filter((x) => x.status === st).length;
  if (!s.sample && !s.draft?.confirmed) return <Needs>Confirm your details in <Link href="/cost/details">Check details</Link> first.</Needs>;

  const applicable = f.length - count("na");
  const inGroup = (x: Finding) => group === null || GROUPS[group][1].some((i) => categories[i] === x.category);
  const shown = f.filter((x) => inGroup(x) && (!filter || x.status === filter)).sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status));
  const toFix = count("action");
  const toCheck = count("missing") + count("verify");

  return (
    <>
      <SampleNote />
      {!s.sample && <RunCheck />}
      {f.length > 0 && (
        <>
          <div className={`hero${toFix ? " maybe" : ""}`}>
            <p className="eyebrow">{s.sample ? "Sample café" : s.draft?.name || "Your shop"}</p>
            <div className="big">{toFix} <small>{toFix === 1 ? "thing to fix" : "things to fix"}</small></div>
            <p>
              {count("satisfied")} of {applicable} requirements look fine from what we know. {toCheck ? `${toCheck} more need papers or a check with JAKIM.` : ""}
            </p>
          </div>
          <div className="chips" style={{ marginTop: 16 }}>
            {(["action", "missing", "verify", "satisfied"] as const).map((st) => (
              <button key={st} className={`chip${filter === st ? " on" : ""}`} onClick={() => setFilter(filter === st ? null : st)}>
                {STATUS_SHORT[st]} <b>{count(st)}</b>
              </button>
            ))}
            <span className="muted small" style={{ alignSelf: "center", margin: "0 4px" }}>·</span>
            {GROUPS.map(([label, idx], i) => (
              <button key={label} className={`chip${group === i ? " on" : ""}`} onClick={() => setGroup(group === i ? null : i)}>
                {label} <b>{f.filter((x) => idx.some((n) => categories[n] === x.category)).length}</b>
              </button>
            ))}
          </div>
          <div className="fold">
            {shown.map((x) => {
              const alts = actions.filter((a) => actionGaps(a).includes(x.id));
              const picked = plan?.plan.actions.find((a) => actionGaps(a).includes(x.id));
              const cheapest = alts.filter(isCosted).filter(canPlan).sort((a, b) => a.upfront + 12 * a.monthly - b.upfront - 12 * b.monthly)[0];
              const est = picked ?? cheapest;
              return (
                <details key={x.id}>
                  <summary>
                    <span>{x.title} <span className={`pill ${STATUS_PILL[x.status]}`}>{STATUS_SHORT[x.status]}</span></span>
                    <span className="muted">{est ? perMonth(est) : x.status === "action" ? "Cost pending" : ""}</span>
                  </summary>
                  <div className="body">
                    <p><b>What to do.</b> {x.next}</p>
                    <dl className="facts">
                      <div><dt>What we saw</dt><dd>{x.situation}{x.businessEvidence?.length ? <span className="muted small"> ({x.businessEvidence.join(", ")})</span> : null}</dd></div>
                      <div><dt>The gap</dt><dd>{x.gap || x.reason}</dd></div>
                      <div>
                        <dt>JAKIM rule</dt>
                        <dd>
                          {x.regulation}
                          {s.result.sources.filter((src) => x.sourceIds.includes(src.id)).map((src) => (
                            <a key={src.id} className="src" href={src.url} target="_blank" rel="noreferrer">{src.reference || src.title} ↗</a>
                          ))}
                        </dd>
                      </div>
                      <div><dt>Priority</dt><dd>{x.priority}{x.mandatory ? ", required" : ", recommended"}</dd></div>
                    </dl>
                    {alts.length > 0 && (
                      <>
                        <p className="small" style={{ marginTop: 14 }}><b>Ways to fix it</b></p>
                        <ul className="plain">
                          {alts.map((a) => (
                            <li key={a.id}>
                              {a.title} <span className="muted small">{perMonth(a)} · {a.days} days{a.verify || a.feasibility === "unresolved" ? " · check first" : ""}</span>
                              {plan?.plan.actions.some((p) => p.id === a.id) && <span className="pill ok" style={{ marginLeft: 6 }}>In your plan</span>}
                            </li>
                          ))}
                        </ul>
                      </>
                    )}
                  </div>
                </details>
              );
            })}
            {s.result.retrievals?.length ? (
              <details>
                <summary>Official sources read <span className="muted">{s.result.retrievals.length}</span></summary>
                <div className="body">
                  <ul className="plain">
                    {s.result.retrievals.map((r) => (
                      <li key={r.id}>
                        <a href={r.url} target="_blank" rel="noreferrer">{r.title} ↗</a>{" "}
                        <span className="muted small">{r.status === "url_context" ? "read live" : r.status === "official_pdf" ? `read from a checked copy${r.verifiedCopyDate ? ` (${r.verifiedCopyDate})` : ""}` : "couldn't read"}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </details>
            ) : null}
          </div>
          {!shown.length && <p className="muted">Nothing in this group.</p>}
          {s.result.notice && <p className="muted small" style={{ marginTop: 12 }}>{s.result.notice}</p>}
        </>
      )}
    </>
  );
}

// ---------- 4. Cheapest plan ----------

const MODES = [
  ["cost", "Lowest cost", "Spend the least in the first year."],
  ["fast", "Fastest", "Finish soonest."],
  ["balanced", "Balanced", "Trades RM 50 for each day saved."],
] as const;

function QuoteForm({ action, quote, save }: { action: Action; quote?: Quote; save: (q: Quote | null) => void }) {
  const [up, setUp] = useState(quote?.upfront.toString() ?? "");
  const [mo, setMo] = useState(quote?.monthly.toString() ?? "");
  return (
    <form className="row" onSubmit={(e) => { e.preventDefault(); if (up !== "" && mo !== "") save({ upfront: Number(up), monthly: Number(mo) }); }}>
      <label className="small">Quoted one-off (RM)<input type="number" min={0} step="0.01" required value={up} onChange={(e) => setUp(e.target.value)} /></label>
      <label className="small">Quoted monthly (RM)<input type="number" min={0} step="0.01" required value={mo} onChange={(e) => setMo(e.target.value)} /></label>
      <button className="btn ghost small" style={{ alignSelf: "end" }}>Use my quote</button>
      {quote && <button type="button" className="link" style={{ alignSelf: "end" }} onClick={() => save(null)}>Remove</button>}
      {(action.verify || action.feasibility === "unresolved") && <span className="muted small">This one still needs checking before it can go in the plan.</span>}
    </form>
  );
}

function SupplierMessage({ draft }: { draft: Profile }) {
  const items = [...new Set(draft.ingredients.filter((r) => r.ingredient && (!r.evidence || r.evidence === "Your shop menu")).map((r) => r.ingredient))].slice(0, 8).join(", ");
  const text = `Hello, could you share current halal evidence for these products: ${items || "[product name and pack size]"}? Please include the manufacturer, certificate scope and expiry, plus a current quote and delivery terms. Thank you.`;
  const [val, setVal] = useState("");
  const [copied, setCopied] = useState(false);
  return (
    <details>
      <summary>Ask your supplier first</summary>
      <div className="body">
        <p className="small">Your current supplier may already have a halal certificate. Ask before switching.</p>
        <textarea rows={4} value={val || text} onChange={(e) => { setVal(e.target.value); setCopied(false); }} style={{ width: "100%" }} />
        <button className="btn ghost small" style={{ marginTop: 8 }} onClick={async () => { try { await navigator.clipboard.writeText(val || text); setCopied(true); } catch { setCopied(false); } }}>
          {copied ? "Copied" : "Copy message"}
        </button>
      </div>
    </details>
  );
}

function Listings({ draft, findings }: { draft: Profile; findings: Finding[] }) {
  const [kind, setKind] = useState<ListingKind | null>(null);
  const [res, setRes] = useState<{ listings: Listing[]; cached: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const milk = draft.ingredients.some((r) => /\b(milk|susu)\b/i.test(r.ingredient + " " + r.menu));
  const training = findings.some((f) => f.category === "Employee training" && ["action", "missing", "verify"].includes(f.status) && /food handler|pengendali makanan/i.test(f.title + " " + f.next));
  if (draft.fictional || (!milk && !training)) return null;
  async function look(k: ListingKind) {
    setKind(k); setRes(null); setBusy(true); setError("");
    try {
      const r = await fetch(`/api/cost/listings/${k}`, { signal: AbortSignal.timeout(12000) });
      if (!r.ok) throw new Error("The lookup failed. Try again or ask for a quote.");
      setRes(await r.json());
    } catch (e) { setError(msg(e)); } finally { setBusy(false); }
  }
  return (
    <details>
      <summary>Real prices online</summary>
      <div className="body">
        <div className="chips">
          {milk && <button className="chip" disabled={busy} onClick={() => void look("milk")}>Halal UHT milk</button>}
          {training && <button className="chip" disabled={busy} onClick={() => void look("food-handler")}>Food handler courses</button>}
        </div>
        {busy && <p className="muted small">Checking shop websites…</p>}
        <Err text={error} />
        {kind && res && (
          <>
            <div className="tiles">
              {res.listings.map((l) => (
                <a className="tile" key={l.id} href={l.url} target="_blank" rel="noreferrer">
                  <span className="k">{l.provider}</span>
                  <span className="v">{l.price === null ? "Ask" : rm(l.price)}</span>
                  <span className="s">{l.label} · {l.unit} ↗</span>
                </a>
              ))}
            </div>
            <p className="muted small">Check it is certified before you buy: <a href={verificationLinks[kind]} target="_blank" rel="noreferrer">official directory ↗</a></p>
          </>
        )}
      </div>
    </details>
  );
}

function Budget() {
  const s = useCost();
  const { profile } = useStore();
  const budget = budgetFor(s, profile);
  const plan = useMemo(() => planFor(s, budget), [s, budget]);
  const actions = useMemo(() => withQuotes(s.result.actions, s.quotes), [s.result.actions, s.quotes]);
  const max = Math.max(10000, Math.min(1_000_000, Math.ceil(budget / 10000) * 10000));
  if (!s.result.findings.length) return <Needs>Run the check in <Link href="/cost/gaps">What&apos;s missing</Link> first. The plan is built from its gaps.</Needs>;
  const sel = plan!.plan;
  const target = plan!.target ?? sel;
  const short = plan!.shortfall ?? 0;
  const draft = s.draft!;
  if (!actions.length)
    return (
      <>
        <SampleNote />
        <div className="hero maybe">
          <p className="eyebrow">Nothing to price yet</p>
          <div className="big">? <small>one-off</small></div>
          <p>The check found no gap it could put a price on. Most items need papers or answers first, so “Is it worth it?” keeps its placeholder for now.</p>
        </div>
        <p className="small" style={{ marginTop: 16 }}>Answer the quick questions on <Link href="/cost/details">Check details</Link> or add papers, then check again.</p>
      </>
    );

  return (
    <>
      <SampleNote />
      {plan!.unresolved.length > 0 ? (
        <div className="hero maybe">
          <p className="eyebrow">Needs prices first</p>
          <div className="big">{sel.upfront ? <>{rm(sel.upfront)}+ <small>one-off so far</small></> : <>? <small>one-off</small></>}</div>
          <p>
            {plan!.unresolved.length} required {plan!.unresolved.length === 1 ? "fix has" : "fixes have"} no firm price yet. Get a quote and enter it under “Pick your own fixes”, and the full cost appears here.
            {!s.sample && " Until then “Is it worth it?” keeps its placeholder."}
          </p>
        </div>
      ) : (
      <div className={`hero${short > 0 ? " maybe" : ""}`}>
        <p className="eyebrow">{short > 0 ? "Over your budget" : "Fits your budget"}</p>
        <div className="big">{rm(target.upfront)} <small>one-off</small></div>
        <p>
          {target.monthly ? `Plus ${rm(target.monthly)} a month. ` : ""}About {Math.max(1, Math.ceil(target.days / 7))} {Math.ceil(target.days / 7) > 1 ? "weeks" : "week"} of work.{" "}
          {short > 0 ? `That is ${rm(short)} more than your ${rm(budget)}. Start with the fixes below and add the rest when you can.` : `Leaves ${rm(plan!.remaining)} of your ${rm(budget)}.`}
        </p>
        {!s.sample && <p className="muted small" style={{ marginTop: 8 }}>This cost and time go straight into <Link href="/viability/certification">Is it worth it?</Link></p>}
      </div>
      )}

      <div className="two" style={{ marginTop: 20 }}>
        <label>
          What you can spend now (RM)
          <input type="number" min={0} max={1_000_000} step={25} value={budget} onChange={(e) => setCost({ budget: Math.min(1_000_000, Math.max(0, Number(e.target.value) || 0)) })} />
        </label>
        <label>
          Monthly limit (RM) <small>optional</small>
          <input type="number" min={0} placeholder="No limit" value={s.monthlyCap ?? ""} onChange={(e) => setCost({ monthlyCap: e.target.value === "" ? null : Math.max(0, Number(e.target.value)) })} />
        </label>
      </div>
      <input type="range" aria-label="Budget" min={0} max={max} step={25} value={budget} onChange={(e) => setCost({ budget: Number(e.target.value) })} style={{ width: "100%", marginTop: 12, accentColor: "var(--green)" }} />
      <div className="chips" style={{ marginTop: 8 }}>
        {MODES.map(([id, name, hint]) => (
          <button key={id} className={`chip${s.mode === id ? " on" : ""}`} title={hint} onClick={() => setCost({ mode: id })}>{name}</button>
        ))}
      </div>

      {!actions.length && <p className="todo">No fixes have prices yet. The action plan lists what to check or collect.</p>}
      {plan!.limited && <p className="todo">Too many combinations to try them all. This plan may not be the very cheapest.</p>}
      {plan!.invalidChoices.length > 0 && <p className="todo">Some fixes you picked are no longer possible, so another option was used.</p>}
      {plan!.deferred.length > 0 && short <= 0 && <p className="todo">Some required fixes can&apos;t be planned yet. They need a check, a quote or another fix first.</p>}

      {actions.length > 0 && (
        <div className="tiles">
          <div className="tile"><span className="k">In this plan, one-off</span><span className="v">{rm(sel.upfront)}</span></div>
          <div className="tile"><span className="k">Each month</span><span className="v">{rm(sel.monthly)}</span></div>
          <div className="tile"><span className="k">First year</span><span className="v">{rm(sel.year)}</span></div>
          <div className="tile"><span className="k">Saved vs priciest</span><span className="v">{plan!.savings === null ? "–" : rm(plan!.savings)}</span></div>
          <div className="tile"><span className="k">Time</span><span className="v">{sel.days} days</span></div>
        </div>
      )}

      <div className="fold">
        <details>
          <summary>Pick your own fixes <span className="muted">{s.result.findings.filter((f) => f.status === "action").length} gaps</span></summary>
          <div className="body">
            {s.result.findings.filter((f) => f.status === "action").map((f) => {
              const alts = actions.filter((a) => actionGaps(a).includes(f.id));
              const plannable = alts.filter(canPlan);
              return (
                <div key={f.id} className="pick">
                  <div className="row" style={{ marginTop: 0, justifyContent: "space-between" }}>
                    <b>{f.title}</b>
                    {f.mandatory && plannable.length > 0 && (
                      <select className="chip" value={s.choices[f.id] || ""} onChange={(e) => setCost({ choices: { ...s.choices, [f.id]: e.target.value } })}>
                        <option value="">Choose for me</option>
                        {plannable.map((a) => <option key={a.id} value={a.id}>{a.title}</option>)}
                      </select>
                    )}
                  </div>
                  <ul className="plain">
                    {alts.map((a) => (
                      <li key={a.id}>
                        {a.title} <span className="muted small">{perMonth(a)} · {a.days} days · {a.costSource}</span>
                        {sel.actions.some((x) => x.id === a.id) && <span className="pill ok" style={{ marginLeft: 6 }}>Chosen</span>}
                        {!s.sample && (!isCosted(a) || s.quotes[a.id]) && (
                          <QuoteForm action={a} quote={s.quotes[a.id]} save={(q) => { const next = { ...s.quotes }; if (q) next[a.id] = q; else delete next[a.id]; setCost({ quotes: next }); }} />
                        )}
                      </li>
                    ))}
                    {!alts.length && <li className="muted">No priced options yet.</li>}
                  </ul>
                </div>
              );
            })}
          </div>
        </details>
        <details>
          <summary>Still to check <span className="muted">{s.result.findings.filter((f) => f.status === "verify" || f.status === "missing" || plan!.deferred.includes(f.id)).length}</span></summary>
          <div className="body">
            <ul className="plain">
              {s.result.findings.filter((f) => f.status === "verify" || f.status === "missing" || plan!.deferred.includes(f.id)).map((f) => (
                <li key={f.id}><b>{f.title}</b><br /><span className="small">{f.next}</span></li>
              ))}
            </ul>
          </div>
        </details>
        <SupplierMessage draft={draft} />
        {!s.sample && <Listings draft={draft} findings={s.result.findings} />}
      </div>
    </>
  );
}

// ---------- 5. Action plan ----------

type Task = { id: string; title: string; how: string; phase: number; sort: number; action?: Action & { upfront: number; monthly: number }; day?: { start: number; end: number } };

function tasksFor(findings: Finding[], plan: Plan | null): Task[] {
  const phases = [1, 2, 2, 3, 3, 4, 5, 5, 4];
  const chosen = plan?.plan.actions ?? [];
  const check = findings.filter((f) => f.status === "missing" || f.status === "verify").map((f) => ({ id: "review:" + f.id, title: f.title, how: f.next, phase: f.status === "missing" ? 1 : phases[categories.indexOf(f.category)] || 1, sort: f.priority === "high" ? 0 : 1 }));
  const fixes = chosen.map((a) => ({ id: a.id, title: a.title, how: a.description, phase: phases[categories.indexOf(findings.find((f) => f.id === a.gapId)?.category ?? categories[0])] || 1, sort: plan?.plan.schedule[a.id]?.start ?? 0, action: a, day: plan?.plan.schedule[a.id] }));
  const later = findings.filter((f) => f.mandatory && f.status === "action" && !chosen.some((a) => actionGaps(a).includes(f.id))).map((f) => ({ id: "defer:" + f.id, title: f.title, how: f.next, phase: 6, sort: f.priority === "high" ? 0 : 1 }));
  [...fixes].sort((a, b) => a.sort - b.sort).forEach((t) => { t.phase = Math.max(t.phase, ...t.action.dependencies.map((id) => fixes.find((x) => x.id === id)?.phase ?? 0)); });
  return [...check, ...fixes, ...later].sort((a, b) => a.phase - b.phase || a.sort - b.sort || a.title.localeCompare(b.title));
}

const PHASES = [
  "Fill in missing details",
  "Get ingredient and supplier proof",
  "Sort out staff and training",
  "Fix the kitchen and routines",
  "Write the paperwork",
  "Review what's left",
  "Apply on MYeHALAL",
];

function PlanStep() {
  const s = useCost();
  const { profile } = useStore();
  const budget = budgetFor(s, profile);
  const plan = useMemo(() => planFor(s, budget), [s, budget]);
  const tasks: Task[] = useMemo(
    () => [
      ...tasksFor(s.result.findings, plan),
      { id: "review-final", title: "Review your proof and finished work", how: "Check every open requirement with JAKIM or an authorised body.", phase: 6, sort: 99 },
      { id: "review-official", title: "Apply on MYeHALAL", how: "Confirm the current application steps and documents with JAKIM, then apply.", phase: 7, sort: 0 },
    ],
    [s.result.findings, plan],
  );
  if (!s.result.findings.length) return <Needs>Run the check in <Link href="/cost/gaps">What&apos;s missing</Link> first.</Needs>;
  const done = tasks.filter((t) => s.done.includes(t.id)).length;
  const pct = Math.round((100 * done) / tasks.length);
  const toggle = (id: string) => setCost((o) => ({ done: o.done.includes(id) ? o.done.filter((x) => x !== id) : [...o.done, id] }));

  return (
    <>
      <SampleNote />
      <div className="hero">
        <p className="eyebrow">{done} of {tasks.length} done</p>
        <div className="big">{pct}%</div>
        <div className="progress"><span style={{ width: `${pct}%` }} /></div>
        <p>{rm(plan?.plan.upfront ?? 0)} one-off and {rm(plan?.plan.monthly ?? 0)} a month for the fixes below, over about {plan?.plan.days ?? 0} days.</p>
      </div>
      <div className="fold">
        {PHASES.map((title, i) => {
          const items = tasks.filter((t) => t.phase === i + 1);
          if (!items.length) return null;
          const left = items.filter((t) => !s.done.includes(t.id)).length;
          return (
            <details key={title} open={i === 0 || left > 0}>
              <summary>{i + 1}. {title} <span className="muted">{left ? `${left} to do` : "done"}</span></summary>
              <div className="body">
                {items.map((t) => (
                  <div key={t.id} className="task">
                    <label className="check">
                      <input type="checkbox" checked={s.done.includes(t.id)} onChange={() => toggle(t.id)} />
                      <span>{t.title}</span>
                    </label>
                    <p className="small">{t.how}</p>
                    {t.action && (
                      <p className="muted small">
                        {perMonth(t.action)} · day {(t.day?.start ?? 0) + 1} to {t.day?.end ?? t.action.days}
                        {t.action.dependencies.length ? ` · after ${t.action.dependencies.map((id) => s.result.actions.find((a) => a.id === id)?.title || id).join(", ")}` : ""}
                      </p>
                    )}
                    {t.id === "review-official" && <a className="small" href="https://www.halal.gov.my/" target="_blank" rel="noreferrer">Official Malaysian halal portal ↗</a>}
                  </div>
                ))}
              </div>
            </details>
          );
        })}
      </div>
      <div className="row">
        <button className="btn ghost" onClick={() => window.print()}>Print the plan</button>
      </div>
      <p className="muted small" style={{ marginTop: 16 }}>
        This is help to get ready, not a JAKIM decision. Check the rules and prices before you spend, and leave certification to JAKIM or an authorised body.
      </p>
    </>
  );
}

export const COST_STEP_COMPONENTS: Record<string, () => ReactNode> = {
  papers: Papers,
  details: Details,
  gaps: Gaps,
  budget: Budget,
  plan: PlanStep,
};

void statuses;
export type { CostState };
