"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/", label: "Home" },
  { href: "/profile", label: "Business profile" },
  { href: "/cost", label: "Cost to go halal" },
  { href: "/viability", label: "Is it worth it?" },
];

export default function Nav() {
  const path = usePathname();
  return (
    <header className="top">
      <Link className="brand" href="/">
        <span className="mark" aria-hidden="true" />
        HalalPath
      </Link>
      <nav className="nav">
        {LINKS.map((l) => {
          const on = l.href === "/" ? path === "/" : path.startsWith(l.href);
          return (
            <Link key={l.href} href={l.href} className={on ? "on" : ""} aria-current={on ? "page" : undefined}>
              {l.label}
            </Link>
          );
        })}
      </nav>
    </header>
  );
}
