"use client";

// Home hero, after the jeppesen.dev hero's design (our own content):
// 1. A big KAMI BER-HALAL wordmark builds itself: "KA" drops in and settles, the green mark sweeps right and back,
//    wiping in the rest of the word.
// 2. The wordmark doubles in size and settles along the bottom of the screen.
// 3. The two-line title fades in, then the short intro and a live preview card.
// 4. Scrolling makes the preview card grow and travel down into the next section.
// Plays once per visit; shows the end state straight away for reduced motion.

import Link from "next/link";
import { useEffect, useLayoutEffect, useRef } from "react";

const PLAYED = "halalpath-hero-played";
const backOut = "cubic-bezier(.34,1.56,.64,1)";
const softBack = "cubic-bezier(.3,1.3,.6,1)";
const power4InOut = "cubic-bezier(.76,0,.24,1)";
const power1In = "cubic-bezier(.47,0,.75,.72)";
const power2Out = "cubic-bezier(.22,.61,.36,1)";

export default function HomeHero({ cta }: { cta: { href: string; label: string } }) {
  const root = useRef<HTMLElement>(null);

  // Fit the wordmark to half the screen width (it doubles at the end).
  useLayoutEffect(() => {
    const word = root.current?.querySelector<HTMLElement>(".jh-word");
    if (!word) return;
    const fit = () => {
      word.style.fontSize = "100px";
      const w = word.querySelector<HTMLElement>(".jh-letters")!.scrollWidth;
      const size = (100 * word.clientWidth * (window.innerWidth < 680 ? 1 : 0.97)) / w;
      word.style.fontSize = `${size}px`;
      // The box is one line of letters tall (line-height .74), so the name can be any length.
      root.current!.style.setProperty("--wh", `${size * 0.74}px`);
      const hdr = document.querySelector<HTMLElement>(".top")?.offsetHeight ?? 64;
      root.current!.style.setProperty("--hdr", `${hdr}px`);
    };
    fit();
    document.fonts?.ready.then(fit);
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);

  // Intro timeline (times in ms, matching the reference's sequence).
  useEffect(() => {
    const el = root.current!;
    const q = (s: string) => el.querySelector<HTMLElement>(s)!;
    const end = () => el.classList.add("jh-done");
    let played = false;
    try { played = sessionStorage.getItem(PLAYED) === "1"; } catch { /* ignore */ }
    if (played || window.matchMedia("(prefers-reduced-motion: reduce)").matches || !el.animate) { end(); return; }
    try { sessionStorage.setItem(PLAYED, "1"); } catch { /* ignore */ }
    el.classList.add("jh-play");
    const vw = window.innerWidth / 100;
    const anims: Animation[] = [];
    const run = (sel: string, kf: Keyframe[], o: KeyframeAnimationOptions) => anims.push(q(sel).animate(kf, { fill: "both", ...o }));
    run(".jh-a", [{ transform: "translateY(-70vh) rotate(-28deg)" }, { transform: "translateY(0) rotate(-28deg)" }], { duration: 800, easing: backOut });
    run(".jh-h", [{ transform: "translateY(-30%)", opacity: 0 }, { transform: "none", opacity: 1 }], { delay: 625, duration: 500, easing: softBack });
    run(".jh-a-in", [{ transform: "rotate(0deg)" }, { transform: "rotate(28deg)" }], { delay: 725, duration: 400, easing: softBack });
    // Out to the right and back, each half eased in and out.
    run(".jh-dot", [{ transform: "translateX(0)", easing: power4InOut }, { transform: `translateX(${45 * vw}px)`, easing: power4InOut, offset: 0.5 }, { transform: "translateX(0)" }], { delay: 705, duration: 3000 });
    run(".jh-rest", [{ clipPath: "inset(0 0 0 100%)" }, { clipPath: "inset(0 0 0 0)" }], { delay: 2685, duration: 600, easing: power1In });
    const vh = window.innerHeight / 100;
    const wh = parseFloat(el.style.getPropertyValue("--wh")) || (100 * vw) / 15.2;
    run(".jh-word", [{ transform: "scale(1)", top: `${50 * vh - wh}px` }, { transform: "scale(2)", top: `${100 * vh - wh}px` }], { delay: 3705, duration: 600, easing: power2Out });
    run(".jh-title", [{ opacity: 0 }, { opacity: 1 }], { delay: 4305, duration: 400 });
    run(".jh-below", [{ opacity: 0 }, { opacity: 1 }], { delay: 4405, duration: 400 });
    const t = window.setTimeout(() => { end(); anims.forEach((a) => a.cancel()); el.classList.remove("jh-play"); }, 4900);
    return () => { window.clearTimeout(t); anims.forEach((a) => a.cancel()); };
  }, []);

  // Scroll: the preview card grows to the grid width and travels down 66vw (desktop only).
  useEffect(() => {
    const el = root.current!;
    const card = el.querySelector<HTMLElement>(".jh-card")!;
    const target = el.querySelector<HTMLElement>(".jh-target")!;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0;
    const update = () => {
      raf = 0;
      if (window.innerWidth < 680) { card.style.cssText = ""; return; }
      const host = card.offsetParent as HTMLElement;
      const hostBox = host.getBoundingClientRect();
      // 0 at the top of the page, 1 once the card's starting spot has scrolled past the top of the screen.
      const p = Math.min(1, Math.max(0, window.scrollY / (hostBox.top + window.scrollY + card.offsetTop + card.offsetHeight)));
      const tb = target.getBoundingClientRect();
      const w0 = host.clientWidth * 0.22, w1 = tb.width;
      const r0 = window.innerWidth * 0.027, r1 = hostBox.right - tb.right;
      card.style.width = `${w0 + (w1 - w0) * p}px`;
      card.style.right = `${r0 + (r1 - r0) * p}px`;
      card.style.transform = `translate3d(0, ${66 * p}vw, 0)`;
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(update); };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => { window.removeEventListener("scroll", onScroll); window.removeEventListener("resize", onScroll); cancelAnimationFrame(raf); };
  }, []);

  return (
    <section className="jh" ref={root} aria-label="Kami Ber-Halal">
      <div className="jh-grid" aria-hidden="true"><div className="jh-target" /></div>
      <div className="jh-word" aria-hidden="true">
        <div className="jh-letters">
          <span className="jh-h">K</span>
          <span className="jh-a"><span className="jh-a-in">A<span className="jh-dot" /></span></span>
          <span className="jh-rest">MI BER-HALAL</span>
        </div>
      </div>
      <div className="jh-content">
        <h1 className="jh-title">
          <span className="b">Should your shop go halal?</span>
          <span>Know the cost and the payback first.</span>
        </h1>
        <div className="jh-below">
          <div className="jh-intro">
            <p>Kami Ber-Halal is a halal-readiness check for Malaysian food businesses. Type your shop&apos;s name and it works out what JAKIM certification costs, how many new customers it could bring, and when it pays for itself.</p>
            <Link className="btn" href={cta.href}>{cta.label} <span className="arr">→</span></Link>
          </div>
          <div className="jh-card" aria-hidden="true">
            <div className="jh-mock">
              <div className="jh-mock-top"><span className="jh-mock-dot" /><span className="jh-mock-dot" /><span className="jh-mock-dot" /><span className="jh-mock-url">kami ber-halal / extra sales</span></div>
              <div className="jh-mock-body">
                <span className="jh-mock-eyebrow">Extra sales a month</span>
                <span className="jh-mock-big">RM 4,280</span>
                <div className="jh-mock-bars">
                  {[62, 48, 80, 35, 70].map((w, i) => <span key={i} style={{ width: `${w}%`, animationDelay: `${i * 0.18}s` }} />)}
                </div>
                <div className="jh-mock-tiles"><span><b>×1.4</b>as busy</span><span><b>57</b>halal nearby</span><span><b>14 mo</b>payback</span></div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
