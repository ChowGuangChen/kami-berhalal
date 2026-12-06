"use client";

// Fades blocks in as they scroll into view. Uses a data attribute (not className) so React re-renders keep it.
// Does nothing when the visitor prefers reduced motion.

import { useEffect } from "react";

const SELECTOR = "main h2, main .card, main .hero, main .tiles, main table, main .fold, main figure, main fieldset, main .rows li, main .cands, main dl.facts, main .numbers, main .map-wrap";

export default function Reveal() {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) return;
    document.documentElement.classList.add("rv-on");
    let delay = 0;
    let timer = 0;
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          const el = e.target as HTMLElement;
          io.unobserve(el);
          el.style.transitionDelay = `${Math.min(delay, 400)}ms`;
          delay += 70;
          el.dataset.rv = "1";
          window.clearTimeout(timer);
          timer = window.setTimeout(() => (delay = 0), 120);
        }
      },
      { rootMargin: "0px 0px -6% 0px" },
    );
    const scan = () => {
      document.querySelectorAll<HTMLElement>(SELECTOR).forEach((el) => {
        if (el.dataset.rv || el.closest("[data-rv]")) return;
        el.dataset.rv = "0";
        io.observe(el);
      });
    };
    scan();
    const mo = new MutationObserver(scan);
    mo.observe(document.body, { childList: true, subtree: true });
    return () => { mo.disconnect(); io.disconnect(); document.documentElement.classList.remove("rv-on"); };
  }, []);
  return null;
}
