"use client";

import { useEffect, useRef } from "react";
import { hash, prefersReducedMotion } from "@/lib/motion";

const DOTS = "●■○▪□•◦";

/** Headline whose key phrase breaks up into dots every few seconds. */
export function Headline({ text, glitch, play }: { text: string; glitch: string; play: boolean }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [before, after] = text.split(glitch);

  useEffect(() => {
    if (!play || prefersReducedMotion()) return;
    const root = ref.current!;
    const letters = [...root.querySelectorAll<HTMLElement>("[data-letter]")];
    let frame = 0;
    let timer = 0;

    const settle = () =>
      letters.forEach((el) => {
        el.textContent = el.dataset.letter!;
        el.style.width = "";
        el.classList.remove("is-dot");
      });
    const run = () => {
      // Hold each letter's width so the line does not shift while it changes.
      const widths = letters.map((el) => el.getBoundingClientRect().width);
      letters.forEach((el, i) => (el.style.width = `${widths[i]}px`));
      const start = performance.now();
      const step = (now: number) => {
        const t = Math.max(0, (now - start) / 900);
        const tick = Math.floor(now / 60);
        letters.forEach((el, i) => {
          const from = (i / letters.length) * 0.45;
          const on = t > from && t < from + 0.5;
          el.classList.toggle("is-dot", on);
          el.textContent = on
            ? DOTS[Math.floor(hash(i, tick) * DOTS.length)]
            : el.dataset.letter!;
        });
        if (t < 1) frame = requestAnimationFrame(step);
        else {
          settle();
          timer = window.setTimeout(run, 3500 + Math.random() * 4000);
        }
      };
      frame = requestAnimationFrame(step);
    };
    timer = window.setTimeout(run, 1400);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
      settle();
    };
  }, [play]);

  return (
    <h1 className="headline" aria-label={text}>
      <span aria-hidden="true">
        {before}
        <span ref={ref} className="headline-glitch">
          {Array.from(glitch, (ch, i) =>
            ch === " " ? " " : (
              <span key={i} data-letter={ch}>
                {ch}
              </span>
            ),
          )}
        </span>
        {after}
      </span>
    </h1>
  );
}
