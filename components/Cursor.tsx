"use client";

import { useEffect, useRef } from "react";
import { prefersReducedMotion } from "@/lib/motion";

type State = "base" | "link" | "press" | "grab" | "drag" | "slide" | "text" | "load" | "no" | "hide";

/** What the thing under the mouse calls for, and the element to frame, if any. */
function read(el: Element | null, x: number): { state: State; frame?: HTMLElement } {
  if (!el || x >= document.documentElement.clientWidth) return { state: "hide" };
  // Browsers always show their own arrow over a scroll bar.
  if (el.matches(".tune-body") && x > el.getBoundingClientRect().left + el.clientWidth) return { state: "hide" };
  if (el.closest("[data-art]")) return { state: "hide" }; // the gallery shows its "View" label
  if (el.closest(".track, .reset:disabled")) return { state: "slide" };
  if (el.closest("input.text")) return { state: "text" };
  if (el.matches('canvas.draggable:is([data-grip="n"], [data-grip="e"], [data-grip="s"], [data-grip="w"])')) return { state: "link" };
  if (el.closest("canvas.draggable")) return { state: "grab" };
  if (el.closest("button:disabled, .switch.off")) return { state: "no" };
  if (el.closest(".stamp-card.front")) return { state: "base" };
  const target = el.closest<HTMLElement>("a, button, .switch");
  if (target) return { state: "link", frame: target.closest(".stamp-card") ? undefined : target };
  if (el.closest(".drop.loading")) return { state: "load" };
  if (el.closest(".drop")) return { state: "link" };
  return { state: "base" };
}

/** A QR corner square that frames what you point at. Mouse only; touch screens never see it. */
export function Cursor() {
  const root = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const ring = useRef<HTMLElement>(null);
  const point = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    const el = root.current!;
    const html = document.documentElement;
    const still = prefersReducedMotion();
    const events = new AbortController();
    const { signal } = events;
    let x = 0, y = 0, fx = 0, fy = 0;
    let inside = false;
    let down = false;
    let held: State | null = null;
    let now: ReturnType<typeof read> = { state: "hide" };
    let modal: Element | null = null;
    let raf = 0, last = 0, checked = 0;

    const update = () => {
      now = held ? { state: held } : read(document.elementFromPoint(x, y), x);
      const state = now.state === "link" && down ? "press" : now.state;
      el.dataset.state = state;
      const style = ring.current!.style;
      if (now.frame) {
        const pad = down ? 0 : 12;
        const { offsetWidth: w, offsetHeight: h } = now.frame;
        const radius = getComputedStyle(now.frame).borderTopLeftRadius;
        // Bare text needs more room at the sides than a filled button.
        style.width = `${w + pad + (parseFloat(radius) ? 0 : 10)}px`;
        const own = radius.endsWith("%") ? h / 2 : parseFloat(radius) || 8;
        style.height = `${h + pad}px`;
        style.borderRadius = `${Math.min(own, h / 2) + pad / 2}px`;
      } else style.width = style.height = style.borderRadius = "";
    };

    const step = (time: number) => {
      raf = requestAnimationFrame(step);
      const dt = Math.min(0.05, (time - last) / 1000);
      last = time;
      // The page can scroll or change under a mouse that is not moving.
      if (time - checked > 100) {
        checked = time;
        // Only the newest top-layer element is on top, so step back in front of a dialog.
        const open = document.querySelector("dialog[open]");
        if (open !== modal) {
          modal = open;
          el.hidePopover?.();
          el.showPopover?.();
        }
        update();
      }
      let tx = x, ty = y;
      if (now.frame) {
        const box = now.frame.getBoundingClientRect();
        tx = box.left + box.width / 2;
        ty = box.top + box.height / 2;
      }
      const ease = still ? 1 : 1 - Math.exp(-(now.frame ? 20 : 55) * dt);
      fx += (tx - fx) * ease;
      fy += (ty - fy) * ease;
      frame.current!.style.transform = `translate3d(${fx.toFixed(1)}px, ${fy.toFixed(1)}px, 0)`;
      point.current!.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    };

    const leave = () => {
      inside = false;
      cancelAnimationFrame(raf);
      el.dataset.state = "hide";
      html.classList.remove("has-finder");
    };
    const move = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") {
        if (inside) leave();
        return;
      }
      x = e.clientX;
      y = e.clientY;
      if (!inside) {
        inside = true;
        [fx, fy] = [x, y];
        html.classList.add("has-finder");
        if (!el.matches(":popover-open")) el.showPopover?.();
        last = performance.now();
        raf = requestAnimationFrame(step);
      }
      update();
    };
    const release = () => {
      down = false;
      held = null;
      if (inside) update();
    };

    window.addEventListener("pointermove", move, { signal, capture: true });
    window.addEventListener("pointerdown", (e) => {
      move(e);
      if (e.pointerType !== "mouse" || e.button !== 0) return;
      down = true;
      // A drag keeps its shape even when the mouse slips off the thing being dragged.
      held = now.state === "slide" ? "slide" : now.state === "grab" ? "drag" : null;
      update();
    }, { signal, capture: true });
    window.addEventListener("pointerup", release, { signal, capture: true });
    window.addEventListener("pointercancel", release, { signal, capture: true });
    window.addEventListener("blur", release, { signal });
    // While a file or link is being dragged the system draws its own cursor.
    window.addEventListener("dragenter", leave, { signal });
    html.addEventListener("pointerleave", leave, { signal });
    return () => {
      events.abort();
      leave();
    };
  }, []);

  return (
    <div ref={root} className="finder" popover="manual" data-state="hide" aria-hidden="true">
      <div ref={frame} className="finder-frame"><i ref={ring} /></div>
      <div ref={point} className="finder-point"><u /><u /><i /></div>
    </div>
  );
}
