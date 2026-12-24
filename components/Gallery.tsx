"use client";

import { useCallback, useEffect, useRef } from "react";
import { gallery } from "@/lib/gallery";
import { clamp, hash, prefersReducedMotion } from "@/lib/motion";
import { Aura } from "./Aura";
import { Headline } from "./Headline";
import { Shader } from "./Shader";
import { site } from "@/lib/site";

export type Arrangement = "spiral" | "orbit";

const ROWS = 5;
const PER_ROW = 12;
const TOTAL = ROWS * PER_ROW;
/** Cards are laid out at this size and scaled down, which keeps them sharp. */
const CARD = 320;
const REST_ZOOM = -0.3;
const MIN_ZOOM = -0.45;
const MAX_ZOOM = 0.85;

/** Every artwork once in a shuffled order, then again, so repeats sit far apart. */
const order = gallery
  .map((_, i) => i)
  .sort((a, b) => hash(a, 7) - hash(b, 7));

const cards = Array.from({ length: TOTAL }, (_, i) => {
  const latitude = 1 - (2 * (i + 0.5)) / TOTAL;
  return {
    art: order[i % order.length],
    spiralAngle: ((i % PER_ROW) / PER_ROW) * Math.PI * 2,
    /** Height along the spiral, in rows. */
    climb: i / PER_ROW,
    latitude,
    ring: Math.sqrt(1 - latitude * latitude),
    globeAngle: i * Math.PI * (3 - Math.sqrt(5)),
    depth: (hash(i, 1) * 2 - 1) * 0.22,
    float: {
      "--tilt": `${((hash(i, 2) < 0.5 ? -1 : 1) * (0.6 + hash(i, 3) * 0.9)).toFixed(2)}deg`,
      animationDuration: `${(6 + hash(i, 4) * 4).toFixed(2)}s`,
      animationDelay: `${(-hash(i, 5) * 10).toFixed(2)}s`,
    } as React.CSSProperties,
  };
});

const layoutFor = (width: number) =>
  width < 640
    ? { fov: 70, camera: 7.5, radius: 4.5, gap: 5.5, card: 1.15 }
    : width < 1024
      ? { fov: 60, camera: 11, radius: 6.5, gap: 5, card: 1.5 }
      : { fov: 50, camera: 13, radius: 7.8, gap: 7, card: 1.7 };

/** A dotted cylinder around the scene, turning gently with the cards. */
const WALL = `
#extension GL_OES_standard_derivatives : enable
precision highp float;
uniform vec2 uRes, uEye; uniform float uScale, uLens, uUnit, uTurn;
void main(){
  vec2 p = gl_FragCoord.xy / uScale - 0.5 * uRes; p.y = -p.y;
  vec3 eye = vec3(uEye, uLens), dir = normalize(vec3(p - uEye, -uLens));
  float radius = 32.0 * uUnit;
  float a = dot(dir.xz, dir.xz), b = dot(eye.xz, dir.xz);
  float k = b*b - a * (dot(eye.xz, eye.xz) - radius*radius);
  if (k < 0.0) discard;
  vec3 hit = eye + dir * ((-b + sqrt(k)) / a);
  vec2 grid = vec2((atan(hit.x, -hit.z) + uTurn) * 24.0, hit.y / uUnit * 0.75);
  vec2 cell = fract(grid) - 0.5;
  float d = length(cell), w = fwidth(grid.y) * 1.2;
  // Some dots are missing, like the light modules of a code.
  float on = step(0.4, fract(sin(dot(vec2(mod(floor(grid.x), 151.0), floor(grid.y)), vec2(12.98, 78.23))) * 43758.5));
  float alpha = (1.0 - smoothstep(0.17 - w, 0.17 + w, d)) * mix(0.04, 0.13, on);
  alpha *= 1.0 - smoothstep(16.0, 26.0, abs(hit.y / uUnit));
  gl_FragColor = vec4(vec3(0.078, 0.173, 0.502) * alpha, alpha);
}`;

type Props = {
  arrangement: Arrangement;
  /** False while the loading cover is up. */
  started: boolean;
  /** Stops the scene while a code is open. */
  paused: boolean;
  onSelect: (index: number) => void;
};

export function Gallery({ arrangement, started, paused, onSelect }: Props) {
  const root = useRef<HTMLDivElement>(null);
  const title = useRef<HTMLDivElement>(null);
  const cursor = useRef<HTMLDivElement>(null);
  const items = useRef<(HTMLDivElement | null)[]>([]);
  const live = useRef({ arrangement, started, paused });
  const wall = useRef({ uEye: [0, 0], uLens: 900, uUnit: 70, uTurn: 0 });
  const wallUniforms = useCallback(() => wall.current, []);

  useEffect(() => {
    live.current = { arrangement, started, paused };
  }, [arrangement, started, paused]);

  useEffect(() => {
    const el = root.current!;
    const still = prefersReducedMotion();
    const spin = still ? 0 : (4.6 * Math.PI) / 180;
    const hasMouse = window.matchMedia("(hover: hover) and (pointer: fine)").matches;

    let width = el.clientWidth;
    let height = el.clientHeight;
    let rotation = Math.PI / PER_ROW;
    let boost = 0;
    let scroll = still ? 0 : -10;
    let scrollTo = scroll;
    let zoom = REST_ZOOM;
    let zoomTo = REST_ZOOM;
    let blend = live.current.arrangement === "spiral" ? 1 : 0;
    let speed = 1;
    let hasStarted = false;
    let px = 0, py = 0, lookX = 0, lookY = 0;
    let mouse: { x: number; y: number } | null = null;
    let cx = 0, cy = 0;
    let hovered: Element | null = null;
    let lastHover = 0;
    let touchY: number | null = null;
    let down = { x: 0, y: 0 };

    const push = (delta: number) => {
      if (live.current.arrangement === "orbit")
        zoomTo = clamp(zoomTo + delta * 0.0011, MIN_ZOOM, MAX_ZOOM);
      else scrollTo -= delta * 0.0048;
      if (!still) boost = clamp(boost + delta * 0.0036, -2, 2);
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      // Firefox can report whole lines instead of pixels.
      push((e.deltaY + e.deltaX) * (e.deltaMode === 1 ? 32 : 1));
    };
    const onTouchStart = (e: TouchEvent) => (touchY = e.touches[0]?.clientY ?? null);
    const onTouchMove = (e: TouchEvent) => {
      const y = e.touches[0]?.clientY;
      if (touchY === null || y === undefined) return;
      if (e.cancelable) e.preventDefault();
      push((touchY - y) * 2.2);
      touchY = y;
    };
    const onTouchEnd = () => (touchY = null);
    const onMove = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      px = (e.clientX / window.innerWidth) * 2 - 1;
      py = (e.clientY / window.innerHeight) * 2 - 1;
      if (!hasMouse) return;
      if (!mouse) [cx, cy] = [e.clientX, e.clientY];
      mouse = { x: e.clientX, y: e.clientY };
      lastHover = 0;
    };
    const onLeave = () => (mouse = null);
    const onDown = (e: PointerEvent) => (down = { x: e.clientX, y: e.clientY });
    const onClick = (e: MouseEvent) => {
      if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 8) return;
      const card = (e.target as Element).closest<HTMLElement>("[data-art]");
      if (card) onSelect(Number(card.dataset.art));
    };

    let last = performance.now();
    let frame = 0;
    const step = (now: number) => {
      frame = requestAnimationFrame(step);
      // On navigation the nodes can go a frame before this loop is stopped.
      if (!cursor.current || !title.current) return;
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      const ease = (rate: number) => 1 - Math.exp(-rate * dt);
      const state = live.current;
      if (state.started && !hasStarted) {
        hasStarted = true;
        scrollTo = 0;
        if (!still) boost = 1.4;
      }

      // What is under the mouse? Cards move by themselves, so keep asking.
      if (now - lastHover > 120) {
        lastHover = now;
        const under =
          mouse && !state.paused && state.started
            ? (document.elementFromPoint(mouse.x, mouse.y)?.closest("[data-art]") ?? null)
            : null;
        if (under !== hovered) {
          hovered?.classList.remove("is-hovered");
          under?.classList.add("is-hovered");
          hovered = under;
        }
        cursor.current.classList.toggle("on", !!hovered);
      }
      if (mouse) {
        const follow = still ? 1 : ease(15);
        cx += (mouse.x - cx) * follow;
        cy += (mouse.y - cy) * follow;
        cursor.current.style.transform = `translate3d(${cx.toFixed(1)}px, ${cy.toFixed(1)}px, 0)`;
      }
      if (state.paused) return;

      lookX += (px - lookX) * ease(4);
      lookY += (py - lookY) * ease(4);
      speed += ((hovered ? 0.35 : 1) - speed) * ease(2.5);
      boost *= Math.pow(0.92, dt * 60);
      rotation += (spin + boost) * speed * dt;
      scroll += (scrollTo - scroll) * ease(10);
      zoom += (zoomTo - zoom) * ease(4);
      const target = state.arrangement === "spiral" ? 1 : 0;
      blend = still || Math.abs(target - blend) < 0.001 ? target : blend + (target - blend) * ease(3.2);

      const layout = layoutFor(width);
      const lens = height / 2 / Math.tan((layout.fov * Math.PI) / 360);
      const unit = lens / layout.camera;
      const eyeX = -lookX * 90;
      const eyeY = -lookY * 60;
      const mix = (globe: number, spiral: number) => globe + (spiral - globe) * blend;
      const column = ROWS * layout.gap;
      const zoomedIn = clamp((zoom - REST_ZOOM) / (MAX_ZOOM * 0.6 - REST_ZOOM), 0, 1);

      cards.forEach((card, i) => {
        const node = items.current[i];
        if (!node) return;
        const a = card.spiralAngle + rotation;
        const b = card.globeAngle + rotation;
        const rs = layout.radius * 0.72 + card.depth * layout.card;
        const rg = layout.radius * 0.8 + card.depth * layout.card;
        const raw = card.climb * layout.gap - scroll;
        const spiralY = ((raw % column) + column) % column - column / 2;
        const x = mix(Math.sin(b) * card.ring * rg, Math.sin(a) * rs) * unit;
        const y = mix(-card.latitude * rg, -spiralY) * unit;
        const depth = mix(Math.cos(b) * card.ring * rg, Math.cos(a) * rs);
        const z = depth * unit + zoom * lens * (1 - blend);
        const distance = (lens - z) / unit;
        // Cards fade out as they pass through the viewer.
        const opacity = clamp((distance - 1.2) / 2.3, 0, 1);
        const f = lens / Math.max(1, lens - z);
        const sx = eyeX + (x - eyeX) * f;
        const sy = eyeY + (y - eyeY) * f;
        const size = layout.card * unit * mix(1, 1.26) * f;
        const seen =
          opacity > 0 &&
          Math.abs(sx) < width / 2 + size &&
          Math.abs(sy) < height / 2 + size;
        node.style.visibility = seen ? "visible" : "hidden";
        if (!seen) return;
        node.style.transform = `translate3d(${sx.toFixed(2)}px, ${sy.toFixed(2)}px, 0) scale(${(size / CARD).toFixed(4)})`;
        node.style.opacity = opacity.toFixed(2);
        // The headline sits at 1000: nearer cards pass over it, others behind.
        node.style.zIndex = String(depth >= 0 ? 1001 + Math.round(depth * 20) : 999 + Math.round(depth * 20));
        const away = clamp((1 - depth / mix(rg, rs)) / 2, 0, 1);
        node.style.setProperty(
          "--fog",
          (0.6 * away ** 1.5 * (1 - zoomedIn * (1 - blend))).toFixed(2),
        );
      });
      title.current.style.transform = `translate3d(${(lookX * 6).toFixed(2)}px, ${(lookY * 6).toFixed(2)}px, 0)`;
      wall.current = { uEye: [eyeX, eyeY], uLens: lens, uUnit: unit, uTurn: rotation * 0.1 };
    };
    frame = requestAnimationFrame(step);

    const resize = new ResizeObserver(() => {
      width = el.clientWidth;
      height = el.clientHeight;
    });
    resize.observe(el);
    const listen = new AbortController();
    const { signal } = listen;
    el.addEventListener("wheel", onWheel, { passive: false, signal });
    el.addEventListener("touchstart", onTouchStart, { passive: true, signal });
    el.addEventListener("touchmove", onTouchMove, { passive: false, signal });
    el.addEventListener("touchend", onTouchEnd, { signal });
    el.addEventListener("pointerdown", onDown, { signal });
    el.addEventListener("click", onClick, { signal });
    window.addEventListener("pointermove", onMove, { passive: true, signal });
    window.addEventListener("blur", onLeave, { signal });
    document.documentElement.addEventListener("pointerleave", onLeave, { signal });
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      listen.abort();
    };
  }, [onSelect]);

  return (
    <>
      <div ref={root} className="gallery">
        <Aura />
        <Shader fragment={WALL} uniforms={wallUniforms} scale={1} fps={60} />
        <div className="cards">
          <div ref={title} className="headline-wrap">
            <Headline text={site.headline} glitch={site.glitch} play={started} />
          </div>
          {cards.map((card, i) => (
            <div
              key={i}
              ref={(node) => {
                items.current[i] = node;
              }}
              data-art={card.art}
              className="card"
              aria-hidden="true"
            >
              <div className="card-float" style={card.float}>
                <div className="card-face">
                  {/* Sizes change every frame, so next/image has nothing to optimise here. */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={gallery[card.art].small} alt="" draggable={false} decoding="async" />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
      <div ref={cursor} className="view-cursor" aria-hidden="true">
        <span className="mono">View</span>
      </div>
    </>
  );
}
