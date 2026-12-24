const GLYPHS = "ABCDEFGHJKLMNPQRSTUVWXYZ0123456789#%&*+=<>/";

export const prefersReducedMotion = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export const clamp = (v: number, min: number, max: number) =>
  Math.min(max, Math.max(min, v));

export const easeOut = (t: number) => 1 - (1 - clamp(t, 0, 1)) ** 3;

/** Repeatable pseudo-random number in [0, 1) for a pair of integers. */
export const hash = (a: number, b = 0) => {
  const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return n - Math.floor(n);
};

/** `text` part-way through decoding: settled up to a moving edge, noise after it. */
export function scrambled(text: string, progress: number, now: number) {
  if (progress >= 1) return text;
  const settled = Math.floor(progress * (text.length + 6)) - 6;
  const tick = Math.floor(now / 45);
  return Array.from(text, (ch, i) =>
    ch === " " || i < settled ? ch : GLYPHS[(i * 7 + tick * 13) % GLYPHS.length],
  ).join("");
}

/** Runs a decode animation and returns a cancel function. */
export function scramble(
  text: string,
  apply: (value: string) => void,
  duration = 450,
) {
  if (prefersReducedMotion()) {
    apply(text);
    return () => {};
  }
  const start = performance.now();
  let frame = requestAnimationFrame(function step(now) {
    const p = Math.max(0, (now - start) / duration);
    apply(scrambled(text, p, now));
    if (p < 1) frame = requestAnimationFrame(step);
  });
  return () => cancelAnimationFrame(frame);
}
