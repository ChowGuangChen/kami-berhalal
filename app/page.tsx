"use client";

import Link from "next/link";
import { useStore } from "@/lib/store";
import { rm } from "@/lib/finance";

export default function Home() {
  const { profile, cost, viability, ready } = useStore();
  return (
    <>
      <h1>Should your restaurant go halal, and what will it cost?</h1>
      <p className="lede">
        HalalPath helps Malaysian F&amp;B owners find the cheapest way to meet JAKIM halal requirements, then checks
        whether certification will pay for itself.
      </p>
      <div className="grid out">
        <div className="card">
          <p className="owner">Start here · shared</p>
          <h3>1. Business profile</h3>
          <p>Tell us about the business once. Both tools use it.</p>
          <p className="muted">{ready && profile.name ? `Saved: ${profile.name}` : "Not filled in yet"}</p>
          <Link className="btn" href="/profile">Open profile</Link>
        </div>
        <div className="card">
          <p className="owner">Module A · owner: teammate</p>
          <h3>2. Cost to go halal</h3>
          <p>Gap analysis against JAKIM requirements, alternative fixes and the lowest-cost plan.</p>
          <p className="muted">{cost ? `Switching cost: ${rm(cost.totalSwitchingCostRM)}` : "Not run yet"}</p>
          <Link className="btn" href="/cost">Open</Link>
        </div>
        <div className="card">
          <p className="owner">Module B · owner: chow</p>
          <h3>3. Is it worth it?</h3>
          <p>Certification cost, expected sales uplift, a paid market survey, then payback and ROI.</p>
          <p className="muted">{viability?.certification ? "In progress" : "Not run yet"}</p>
          <Link className="btn" href="/viability">Open</Link>
        </div>
      </div>
    </>
  );
}
