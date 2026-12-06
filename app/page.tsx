"use client";

import Link from "next/link";
import { useStore } from "@/lib/store";
import { rm } from "@/lib/finance";
import HomeHero from "@/components/HomeHero";

const WORDS = ["JAKIM requirements", "MYeHALAL", "Google Maps", "Gemini", "Census 2020", "Nearby halal shops", "Payback time", "Local survey", "Lowest-cost fixes"];

export default function Home() {
  const { profile, cost, viability, ready } = useStore();
  const rows = [
    { href: "/profile", title: "Your shop", text: "Type the shop name. We fill in the rest from Google Maps and Gemini.", st: ready && profile.name ? ["Found", profile.name] : ["Start here", ""] },
    { href: "/cost", title: "Cost to go halal", text: "What JAKIM needs from your kitchen, and the cheapest way to get there.", st: cost ? ["Switching cost", rm(cost.totalSwitchingCostRM)] : ["Not run yet", ""] },
    { href: "/viability", title: "Is it worth it?", text: "New customers nearby, the cost of certification, and when it pays back.", st: viability?.uplift ? ["Extra sales", `${rm(viability.uplift.extraMonthlyRevenueRM)}/mo`] : ["Not run yet", ""] },
  ];
  return (
    <>
      <HomeHero cta={{ href: "/profile", label: ready && profile.name ? "Continue" : "Find your shop" }} />
      <section className="jh-after">
        <p className="eyebrow">Why it matters</p>
        <p className="statement">Going halal can win a whole new crowd, <em>or quietly lose your regulars.</em> See which before you spend.</p>
      </section>
      <div className="marquee" aria-hidden="true"><div>{[...WORDS, ...WORDS].map((w, i) => <span key={i}>{w}</span>)}</div></div>
      <ol className="rows">
        {rows.map((r, i) => (
          <li key={r.href}>
            <Link href={r.href}>
              <span className="n">0{i + 1}</span>
              <h3>{r.title}</h3>
              <span className="st">{r.st[0]}{r.st[1] && <b>{r.st[1]}</b>}</span>
              <p>{r.text}</p>
            </Link>
          </li>
        ))}
      </ol>
    </>
  );
}
