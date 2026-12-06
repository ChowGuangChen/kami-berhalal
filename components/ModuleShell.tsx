"use client";

// Shared layout for a multi-step module: a step bar on top, the step's question and answer below,
// Back / Next at the bottom. Both modules use it so they look the same.

import Link from "next/link";
import type { ReactNode } from "react";
import { useStore } from "@/lib/store";

export interface StepDef {
  slug: string;
  title: string;
  summary: string;
}

export default function ModuleShell({
  base,
  title,
  steps,
  current,
  top,
  children,
}: {
  base: string; // e.g. "/cost"
  title: string;
  owner?: string; // kept for the modules that still pass it; not shown
  steps: StepDef[];
  current: string;
  top?: ReactNode; // shown under the step title on every step, e.g. the numbers the estimate uses
  children: ReactNode;
}) {
  const { profile, ready } = useStore();
  const i = steps.findIndex((s) => s.slug === current);
  const prev = steps[i - 1];
  const next = steps[i + 1];
  const step = steps[i];

  return (
    <div className="module">
      <ol className="steps" aria-label={`${title} steps`}>
        {steps.map((s, n) => (
          <li key={s.slug}>
            <Link href={`${base}/${s.slug}`} className={s.slug === current ? "on" : n < i ? "done" : ""} aria-current={s.slug === current ? "step" : undefined}>
              <span className="n">{n < i ? "✓" : n + 1}</span>
              {s.title}
            </Link>
          </li>
        ))}
      </ol>
      <section>
        <p className="eyebrow">{title} · {i + 1} of {steps.length}</p>
        <h1 key={current}>{step?.title}</h1>
        <p className="lede">{step?.summary}</p>
        {ready && !profile.name && (
          <div className="todo">
            Start by finding your shop on <Link href="/profile">Your shop</Link>. Everything here is filled in from it.
          </div>
        )}
        {top}
        {children}
        <nav className="pager" aria-label="Steps">
          {prev ? <Link className="btn ghost" href={`${base}/${prev.slug}`}>← {prev.title}</Link> : <span />}
          {next && <Link className="btn" href={`${base}/${next.slug}`}>{next.title} <span className="arr">→</span></Link>}
        </nav>
      </section>
    </div>
  );
}
