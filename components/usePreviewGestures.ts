import { useEffect, useRef, type PointerEvent, type RefObject } from "react";
import { clamp } from "@/lib/motion";
import { QUIET, type Code, type Settings } from "@/lib/qr";

type Point = { x: number; y: number };
type Grip = "n" | "e" | "s" | "w" | "area" | "picture";
type Options = {
  canvas: RefObject<HTMLCanvasElement | null>;
  code: Code | null;
  settings: Settings;
  hasPicture: boolean;
  showOutline: boolean;
  change: (patch: (s: Settings) => Partial<Settings>) => void;
};

const ZOOM = [0.5, 3] as const;
const tenth = (v: number) => Math.round(v * 10) / 10;

/** What a press at `p` takes hold of. `near` means the outline itself, not just open space. */
function gripAt(p: Point, areaPx: number, reach: number, o: Options): { grip: Grip | null; near: boolean } {
  const s = o.settings;
  const hasArea = s.focusShape !== "none";
  if (o.showOutline) {
    const dx = p.x - 0.5 - s.focusX / 100;
    const dy = p.y - 0.5 - s.focusY / 100;
    const rx = s.focusW / 200;
    const ry = s.focusH / 200;
    const handles: [Grip, number, number][] = [["e", rx, 0], ["w", -rx, 0], ["s", 0, ry], ["n", 0, -ry]];
    for (const [grip, hx, hy] of handles)
      if (Math.hypot(dx - hx, dy - hy) * areaPx < reach) return { grip, near: true };
    const u = Math.abs(dx) / rx;
    const v = Math.abs(dy) / ry;
    const d = s.focusShape === "rect" ? Math.max(u, v) : Math.hypot(u, v);
    if (Math.abs(d - 1) * Math.min(rx, ry) * areaPx < reach * 0.8) return { grip: "area", near: true };
  }
  return { grip: o.hasPicture ? "picture" : hasArea ? "area" : null, near: false };
}

/** Zooms by `factor`, keeping whatever is under `from` beneath `to`. */
function zoomAt(s: Settings, factor: number, from: Point, to = from): Partial<Settings> {
  const zoom = clamp(Math.round(s.zoom * factor * 1000) / 1000, ...ZOOM);
  const place = (pos: number, a: number, b: number) =>
    tenth(clamp((b - (a - 0.5 - pos / 200) * (zoom / s.zoom) - 0.5) * 200, -100, 100));
  return { zoom, posX: place(s.posX, from.x, to.x), posY: place(s.posY, from.y, to.y) };
}

/**
 * Direct editing on the preview: drag the picture, wheel or pinch to zoom it, drag the
 * outline to move the subject area and its handles to resize it.
 */
export function usePreviewGestures(options: Options) {
  const live = useRef(options);
  useEffect(() => {
    live.current = options;
  });
  const pointers = useRef(new Map<number, Point>());
  const drag = useRef<{ grip: Grip | "pinch"; from: Point; spread: number; settings: Settings } | null>(null);
  const { canvas } = options;

  /** Client position to 0-1 across the code. The card may lean, so measure its flat parent. */
  const locate = (clientX: number, clientY: number) => {
    const box = canvas.current!.parentElement!.parentElement!.getBoundingClientRect();
    const n = live.current.code?.count ?? 1;
    const at = (t: number) => (t * (n + QUIET * 2) - QUIET) / n;
    return {
      point: { x: at((clientX - box.left) / box.width), y: at((clientY - box.top) / box.height) },
      areaPx: (box.width * n) / (n + QUIET * 2),
    };
  };

  /** Starts, or restarts after a finger is added or lifted, from where things are now. */
  const begin = (grip: Grip) => {
    const [a, b] = [...pointers.current.values()];
    const { settings } = live.current;
    drag.current = b
      ? { grip: "pinch", from: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, spread: Math.hypot(a.x - b.x, a.y - b.y), settings }
      : { grip, from: a, spread: 0, settings };
  };

  useEffect(() => {
    const el = canvas.current!;
    const events = new AbortController();
    const { signal } = events;
    let scrolled = -1000;
    window.addEventListener("scroll", () => (scrolled = performance.now()), { signal, passive: true });
    el.addEventListener("wheel", (e) => {
      const { hasPicture, settings, change, code } = live.current;
      if (!hasPicture || !code) return;
      const pinch = e.ctrlKey || e.metaKey; // how trackpads report a pinch
      if (!pinch) {
        // A page scroll that happens to pass over the card carries on scrolling.
        if (performance.now() - scrolled < 250) return;
        if (settings.zoom === (e.deltaY > 0 ? ZOOM[0] : ZOOM[1])) return;
      }
      e.preventDefault();
      const delta = e.deltaY * (e.deltaMode === 1 ? 16 : 1);
      const factor = Math.exp(pinch ? -clamp(delta, -25, 25) * 0.01 : -clamp(delta, -120, 120) * 0.0012);
      const { point } = locate(e.clientX, e.clientY);
      change((s) => zoomAt(s, factor, point));
    }, { signal, passive: false });
    return () => events.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- everything it reads is a ref
  }, []);

  const end = (e: PointerEvent) => {
    if (!pointers.current.delete(e.pointerId)) return;
    if (pointers.current.size) begin("picture");
    else {
      drag.current = null;
      canvas.current!.removeAttribute("data-held");
    }
  };

  return {
    onPointerDown: (e: PointerEvent) => {
      const o = live.current;
      if (e.button !== 0 || !o.code) return;
      const { point, areaPx } = locate(e.clientX, e.clientY);
      if (drag.current) {
        // A second finger turns a drag into a pinch; more are ignored.
        if (!o.hasPicture || pointers.current.size !== 1) return;
      }
      const { grip } = gripAt(point, areaPx, e.pointerType === "mouse" ? 14 : 24, o);
      if (!grip) return;
      pointers.current.set(e.pointerId, point);
      e.currentTarget.setPointerCapture(e.pointerId);
      e.currentTarget.setAttribute("data-held", "");
      begin(grip);
    },
    onPointerMove: (e: PointerEvent) => {
      const o = live.current;
      if (!o.code) return;
      const { point, areaPx } = locate(e.clientX, e.clientY);
      const d = drag.current;
      if (!d) {
        const { grip, near } = gripAt(point, areaPx, 14, o);
        e.currentTarget.setAttribute("data-grip", grip ?? "");
        e.currentTarget.setAttribute("data-near", String(near));
        return;
      }
      if (!pointers.current.has(e.pointerId)) return;
      pointers.current.set(e.pointerId, point);
      const s = d.settings;
      if (d.grip === "pinch") {
        const [a, b] = [...pointers.current.values()];
        const to = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        const factor = Math.hypot(a.x - b.x, a.y - b.y) / Math.max(0.01, d.spread);
        o.change(() => zoomAt(s, factor, d.from, to));
        return;
      }
      const dx = point.x - d.from.x;
      const dy = point.y - d.from.y;
      const size = (v: number) => tenth(clamp(v, 10, 100));
      const patch: Partial<Settings> =
        d.grip === "picture"
          ? { posX: tenth(clamp(s.posX + dx * 200, -100, 100)), posY: tenth(clamp(s.posY + dy * 200, -100, 100)) }
          : d.grip === "area"
            ? { focusX: tenth(clamp(s.focusX + dx * 100, -50, 50)), focusY: tenth(clamp(s.focusY + dy * 100, -50, 50)) }
            : d.grip === "e" || d.grip === "w"
              ? { focusW: size(s.focusW + dx * (d.grip === "e" ? 200 : -200)) }
              : { focusH: size(s.focusH + dy * (d.grip === "s" ? 200 : -200)) };
      o.change(() => patch);
    },
    onPointerUp: end,
    onPointerCancel: end,
  };
}
