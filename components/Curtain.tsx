"use client";

import { useEffect, useRef } from "react";
import { clamp, hash } from "@/lib/motion";

const DURATION = 950;

/** Loading cover that breaks into dots and shrinks away from the middle out. */
export function Curtain({ open, onDone }: { open: boolean; onDone: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!open) return;
    const canvas = ref.current!;
    const ctx = canvas.getContext("2d")!;
    const ratio = Math.min(devicePixelRatio || 1, 2);
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    canvas.width = w * ratio;
    canvas.height = h * ratio;
    ctx.scale(ratio, ratio);
    const cell = Math.max(w, h) / 22;
    const cols = Math.ceil(w / cell);
    const rows = Math.ceil(h / cell);
    const far = Math.hypot(cols, rows) / 2;
    const colour = getComputedStyle(canvas).backgroundColor;
    const start = performance.now();
    let frame = 0;
    const step = (now: number) => {
      const t = Math.max(0, (now - start) / DURATION);
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = colour;
      ctx.beginPath();
      for (let r = 0; r < rows; r++)
        for (let c = 0; c < cols; c++) {
          const distance = Math.hypot(c + 0.5 - cols / 2, r + 0.5 - rows / 2) / far;
          const delay = (distance * 0.7 + hash(r, c) * 0.3) * 0.65;
          // 0.75 of a cell reaches the corners, so the cover starts solid.
          const radius = cell * 0.75 * (1 - clamp((t - delay) / 0.35, 0, 1));
          if (radius <= 0) continue;
          const x = (c + 0.5) * cell;
          const y = (r + 0.5) * cell;
          ctx.moveTo(x + radius, y);
          ctx.arc(x, y, radius, 0, Math.PI * 2);
        }
      ctx.fill();
      canvas.style.background = "none";
      if (t < 1) frame = requestAnimationFrame(step);
      else onDone();
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [open, onDone]);

  return <canvas ref={ref} aria-hidden="true" className={open ? "curtain open" : "curtain"} />;
}
