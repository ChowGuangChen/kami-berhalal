"use client";

import { Suspense } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/", label: "Home" },
  { href: "/profile", label: "Your shop" },
  { href: "/cost", label: "Cost to go halal" },
  { href: "/viability", label: "Is it worth it?" },
];

function Links({ path }: { path: string | null }) {
  return (
    <>
      {LINKS.map((l) => {
        const on = path != null && (l.href === "/" ? path === "/" : path.startsWith(l.href));
        return (
          <Link key={l.href} href={l.href} className={on ? "on" : ""} aria-current={on ? "page" : undefined}>
            {l.label}
          </Link>
        );
      })}
    </>
  );
}

// Reading the URL sits inside <Suspense> so pages with dynamic URLs (e.g. survey links /s/[id]) can still prerender.
function ActiveLinks() {
  return <Links path={usePathname()} />;
}

export default function Nav() {
  return (
    <header className="top">
      <Link className="brand" href="/">
        <span className="mark" aria-hidden="true" />
        Kami Ber-Halal
      </Link>
      <nav className="nav">
        <Suspense fallback={<Links path={null} />}>
          <ActiveLinks />
        </Suspense>
      </nav>
    </header>
  );
}
