"use client";

// Shared layout for a multi-step module: step rail on the left, step content on the right,
// Back / Next buttons at the bottom. Both modules use it so they look the same.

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
  owner,
  steps,
  current,
  children,
}: {
  base: string; // e.g. "/cost"
  title: string;
  owner: string;
  steps: StepDef[];
  current: string;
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
            <Link href={`${base}/${s.slug}`} className={s.slug === current ? "on" : ""}>
              <span className="n">{n + 1}</span>
              {s.title}
            </Link>
          </li>
        ))}
      </ol>
      <section>
        <p className="muted small">
          {title} · step {i + 1} of {steps.length} · owner: {owner}
        </p>
        <h1>{step?.title}</h1>
        <p className="lede">{step?.summary}</p>
        {ready && !profile.name && (
          <div className="todo">
            No business profile yet. <Link href="/profile">Fill in the business profile</Link> first, or load the sample
            business there.
          </div>
        )}
        {children}
        <div className="row">
          {prev && (
            <Link className="btn ghost" href={`${base}/${prev.slug}`}>
              Back: {prev.title}
            </Link>
          )}
          {next && (
            <Link className="btn" href={`${base}/${next.slug}`}>
              Next: {next.title}
            </Link>
          )}
        </div>
      </section>
    </div>
  );
}
