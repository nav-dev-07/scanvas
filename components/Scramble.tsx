"use client";

import { useEffect, useRef } from "react";
import { scramble } from "@/lib/motion";

/** Monospaced label that decodes itself when its link or button is hovered. */
export function Scramble({ children }: { children: string }) {
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const el = ref.current!;
    const host = el.closest("a, button");
    let stop = () => {};
    const run = () => {
      stop();
      stop = scramble(children, (v) => (el.textContent = v));
    };
    host?.addEventListener("pointerenter", run);
    host?.addEventListener("focus", run);
    return () => {
      stop();
      el.textContent = children;
      host?.removeEventListener("pointerenter", run);
      host?.removeEventListener("focus", run);
    };
  }, [children]);

  return (
    <span ref={ref} className="link-text">
      {children}
    </span>
  );
}
