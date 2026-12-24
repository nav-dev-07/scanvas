"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { clamp, prefersReducedMotion, scrambled } from "@/lib/motion";
import { site } from "@/lib/site";
import { Scramble } from "./Scramble";

function Panel({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  useEffect(() => {
    if (prefersReducedMotion()) return;
    const lines = [...ref.current!.querySelectorAll<HTMLElement>("[data-line]")];
    const text = [site.name, ...site.about];
    const start = performance.now();
    let frame = 0;
    const step = (now: number) => {
      let busy = false;
      lines.forEach((el, i) => {
        const t = clamp((now - start - 180 - i * 220) / 1000, 0, 1);
        el.textContent = scrambled(text[i], t, now);
        el.style.opacity = t > 0 ? "1" : "0";
        if (t < 1) busy = true;
      });
      if (busy) frame = requestAnimationFrame(step);
    };
    step(start);
    return () => {
      cancelAnimationFrame(frame);
      lines.forEach((el, i) => {
        el.textContent = text[i];
        el.style.opacity = "";
      });
    };
  }, []);

  return (
    <div ref={ref} id="about-panel" className="about-panel mono">
      <div className="about-head">
        <p data-line aria-label={site.name}>{site.name}</p>
        <button type="button" onClick={onClose}>
          <Scramble>Close ×</Scramble>
        </button>
      </div>
      {site.about.map((line) => (
        <p key={line} data-line aria-label={line}>{line}</p>
      ))}
    </div>
  );
}



export function About() {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  return (
    <div className="about">
      {open && <Panel onClose={close} />}
      <button
        type="button"
        className="mono"
        aria-expanded={open}
        aria-controls="about-panel"
        onClick={() => setOpen(!open)}
      >
        <Scramble>About</Scramble>
      </button>
    </div>
  );
}
