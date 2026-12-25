import qrcode from "qrcode-generator";
import { clamp, easeOut, hash } from "./motion";

export type FocusShape = "ellipse" | "rect" | "none";
export type Format = "card" | "stamp";

export type Settings = {
  zoom: number;
  posX: number;
  posY: number;
  brightness: number;
  contrast: number;
  saturation: number;
  imageOpacity: number;
  focusShape: FocusShape;
  focusX: number;
  focusY: number;
  focusW: number;
  focusH: number;
  focusFeather: number;
  focusOpacity: number;
  bgOpacity: number;
  guard: number;
};

export const DEFAULTS: Settings = {
  zoom: 1,
  posX: 0,
  posY: 0,
  brightness: 1,
  contrast: 1,
  saturation: 1,
  imageOpacity: 100,
  focusShape: "ellipse",
  focusX: 0,
  focusY: 8,
  focusW: 58,
  focusH: 80,
  focusFeather: 35,
  focusOpacity: 40,
  bgOpacity: 100,
  guard: 50,
};

export type Picture = {
  /** Changes whenever the picture does, so cached layers can be dropped. */
  id: number;
  source: CanvasImageSource;
  width: number;
  height: number;
};

export type Code = {
  count: number;
  isDark: (row: number, col: number) => boolean;
  /** Centres of the small alignment squares. */
  alignment: [number, number][];
};

export const INK = "#0a0b21";
/** Light grey behind the code, and for its light dots so the two blend. */
export const PAPER = "#ebecef";
const INK_LUMA = 0.05;
const PAPER_LUMA = 0.925;
/** Blank modules around the code. Scanners need four. */
export const QUIET = 4;
const DOT = 0.43;

/** Adds https:// when the text has no scheme of its own. */
export function normalizePayload(text: string) {
  const value = text.trim();
  if (!value) return " ";
  return /^[a-z][a-z0-9+.-]*:/i.test(value) ? value : `https://${value}`;
}

/** Returns null when the text is too long for any QR code. */
export function encode(payload: string): Code | null {
  try {
    const qr = qrcode(0, "H");
    // The library writes one byte per character, so hand it UTF-8 bytes.
    const bytes = new TextEncoder().encode(payload);
    qr.addData(Array.from(bytes, (b) => String.fromCharCode(b)).join(""), "Byte");
    qr.make();
    const count = qr.getModuleCount();
    return {
      count,
      isDark: (row, col) => qr.isDark(row, col),
      alignment: alignmentCentres(count),
    };
  } catch {
    return null;
  }
}

function alignmentCentres(count: number): [number, number][] {
  const version = (count - 17) / 4;
  if (version === 1) return [];
  const perSide = Math.floor(version / 7) + 2;
  const step =
    version === 32 ? 26 : Math.ceil((version * 4 + 4) / (perSide * 2 - 2)) * 2;
  const axis = [6];
  for (let i = perSide - 2; i >= 0; i--) axis.push(count - 7 - i * step);
  const last = count - 7;
  return axis.flatMap((r) =>
    axis
      .filter(
        (c) =>
          !((r === 6 && c === 6) || (r === 6 && c === last) || (r === last && c === 6)),
      )
      .map((c): [number, number] => [r, c]),
  );
}

type Kind = "marker" | "timing" | "solid" | "dot";

/** Which modules may fade for the picture ("dot") and which must stay strong. */
function kindOf(r: number, c: number, { count: n, alignment }: Code): Kind {
  const inFinder =
    (r < 8 && c < 8) || (r < 8 && c >= n - 8) || (r >= n - 8 && c < 8);
  if (inFinder) return "marker";
  if (alignment.some(([ar, ac]) => Math.abs(r - ar) <= 2 && Math.abs(c - ac) <= 2))
    return "marker";
  if (r === 6 || c === 6) return "timing";
  const formatInfo =
    (r === 8 && (c <= 8 || c >= n - 8)) || (c === 8 && (r <= 8 || r >= n - 8));
  const versionInfo =
    n >= 45 &&
    ((r < 6 && c >= n - 11 && c < n - 8) || (c < 6 && r >= n - 11 && r < n - 8));
  return formatInfo || versionInfo ? "solid" : "dot";
}

/** 1 inside the subject area, 0 outside, smooth across the soft edge. */
function focusAt(x: number, y: number, s: Settings) {
  if (s.focusShape === "none") return 0;
  const dx = Math.abs(x - 0.5 - s.focusX / 100) / Math.max(0.01, s.focusW / 200);
  const dy = Math.abs(y - 0.5 - s.focusY / 100) / Math.max(0.01, s.focusH / 200);
  const d = s.focusShape === "rect" ? Math.max(dx, dy) : Math.hypot(dx, dy);
  const inner = 1 - s.focusFeather / 100;
  if (d <= inner) return 1;
  if (d >= 1) return 0;
  const t = (1 - d) / (1 - inner);
  return t * t * (3 - 2 * t);
}

function newCanvas(size: number) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  return canvas;
}

/** The picture, cropped, moved and colour-adjusted, on a transparent square. */
function pictureLayer(picture: Picture, s: Settings, size: number) {
  const px = Math.max(1, Math.min(4096, Math.ceil(size)));
  const canvas = newCanvas(px);
  const adjusts = s.brightness !== 1 || s.contrast !== 1 || s.saturation !== 1;
  const ctx = canvas.getContext("2d", { willReadFrequently: adjusts })!;
  ctx.imageSmoothingQuality = "high";
  const scale = Math.max(px / picture.width, px / picture.height) * s.zoom;
  const w = picture.width * scale;
  const h = picture.height * scale;
  ctx.drawImage(
    picture.source,
    (px - w) / 2 + ((s.posX / 100) * px) / 2,
    (px - h) / 2 + ((s.posY / 100) * px) / 2,
    w,
    h,
  );
  if (adjusts) {
    const image = ctx.getImageData(0, 0, px, px);
    const d = image.data; // clamps to 0-255 on write
    const tone = (v: number) => (v * s.brightness - 127.5) * s.contrast + 127.5;
    for (let i = 0; i < d.length; i += 4) {
      const r = tone(d[i]);
      const g = tone(d[i + 1]);
      const b = tone(d[i + 2]);
      const grey = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      d[i] = grey + (r - grey) * s.saturation;
      d[i + 1] = grey + (g - grey) * s.saturation;
      d[i + 2] = grey + (b - grey) * s.saturation;
    }
    ctx.putImageData(image, 0, 0);
  }
  return canvas;
}

/** Average brightness (0-1) of the picture under every module. */
function lumaUnder(layer: HTMLCanvasElement | null, opacity: number, count: number) {
  const luma = new Float32Array(count * count).fill(PAPER_LUMA);
  if (!layer) return luma;
  const cell = 6;
  const size = count * cell;
  const ctx = newCanvas(size).getContext("2d", { willReadFrequently: true })!;
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, size, size);
  ctx.globalAlpha = opacity;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(layer, 0, 0, size, size);
  const { data } = ctx.getImageData(0, 0, size, size);
  luma.fill(0);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      luma[Math.floor(y / cell) * count + Math.floor(x / cell)] +=
        (0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]) /
        (255 * cell * cell);
    }
  }
  return luma;
}

/**
 * How strongly to draw each dot, and the share of dots that barely stand out.
 * Scan protection lifts dots that would vanish into the picture beneath them.
 */
function dotOpacity(code: Code, luma: Float32Array, s: Settings) {
  const n = code.count;
  const opacity = new Float32Array(n * n).fill(1);
  const needed = s.guard > 0 ? 0.15 + 0.35 * (s.guard / 100) : 0;
  let dots = 0;
  let weak = 0;
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (kindOf(r, c, code) !== "dot") continue;
      dots++;
      const i = r * n + c;
      const dark = code.isDark(r, c);
      const contrast = Math.abs(luma[i] - (dark ? INK_LUMA : PAPER_LUMA));
      const alreadyReads = dark ? luma[i] < 0.35 : luma[i] > 0.65;
      const focus = focusAt((c + 0.5) / n, (r + 0.5) / n, s);
      let a = (s.bgOpacity + (s.focusOpacity - s.bgOpacity) * focus) / 100;
      if (!alreadyReads && contrast > 0.001 && a * contrast < needed)
        a = clamp(needed / contrast, a, 1);
      if (!alreadyReads && a * contrast < 0.25) weak++;
      opacity[i] = a;
    }
  }
  return { opacity, risk: dots ? weak / dots : 0 };
}

/** Rounded concentric squares: `rings` is [size, colour] from outside in. */
function marker(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  m: number,
  rings: [number, string, number][],
) {
  for (const [size, colour, radius] of rings) {
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.roundRect(cx - (size * m) / 2, cy - (size * m) / 2, size * m, size * m, radius * m);
    ctx.fill();
  }
}

export type LayerCache = {
  key?: string;
  layer?: HTMLCanvasElement | null;
  luma?: Float32Array;
};

export type DrawOptions = {
  code: Code;
  settings: Settings;
  picture: Picture | null;
  size: number;
  format: Format;
  /** Seconds into the build-up animation; leave out for the finished code. */
  build?: number;
  /** Modules that differ from this older code flip over; `t` is seconds since the change. */
  flip?: { from: Code; t: number };
  /** Reuses the picture layer between draws of the same canvas. */
  cache?: LayerCache;
};

/** Length of the flip after the link changes, in seconds. */
export const FLIP_TIME = 0.65;

/** Draws the whole code and returns the share of dots at risk (0-1). */
export function drawCode(canvas: HTMLCanvasElement, o: DrawOptions) {
  const { code, settings: s, picture, size, build } = o;
  const n = code.count;
  const m = size / (n + QUIET * 2);
  const pad = QUIET * m;
  if (canvas.width !== size) canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  ctx.globalAlpha = 1;
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, size, size);

  const cache = o.cache ?? {};
  const key = [
    picture?.id, n, size, s.zoom, s.posX, s.posY,
    s.brightness, s.contrast, s.saturation, s.imageOpacity,
  ].join();
  if (cache.key !== key) {
    cache.key = key;
    cache.layer = picture && pictureLayer(picture, s, n * m);
    cache.luma = lumaUnder(cache.layer, s.imageOpacity / 100, n);
  }
  if (cache.layer) {
    ctx.globalAlpha = s.imageOpacity / 100;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(cache.layer, pad, pad, n * m, n * m);
  }

  const { opacity, risk } = dotOpacity(code, cache.luma!, s);
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const kind = kindOf(r, c, code);
      if (kind === "marker") continue;
      // While building, each dot drops into place at its own moment.
      const t = build === undefined ? 1 : easeOut((build - 0.4 - hash(r, c) * 0.9) / 0.35);
      if (t <= 0) continue;
      const x = pad + c * m;
      const y = pad + r * m - (1 - t) * m * 3;
      let dark = code.isDark(r, c);
      let grown = 1;
      if (o.flip && kind !== "timing") {
        // A code of another size has no matching modules, so all of its dots flip.
        const { from } = o.flip;
        const before = from.count === n ? from.isDark(r, c) : !dark;
        if (before !== dark) {
          const turn = clamp((o.flip.t - hash(r, c) * 0.3) / (FLIP_TIME - 0.3), 0, 1);
          grown = Math.abs(Math.cos(turn * Math.PI));
          if (turn < 0.5) dark = before;
        }
      }
      ctx.fillStyle = dark ? INK : PAPER;
      ctx.globalAlpha = opacity[r * n + c] * t;
      if (kind === "timing") {
        ctx.fillRect(x, y, m + 0.3, m + 0.3);
      } else {
        ctx.beginPath();
        ctx.arc(x + m / 2, y + m / 2, (m * DOT * grown) / 2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  ctx.globalAlpha = build === undefined ? 1 : easeOut((build - 1.2) / 0.4);
  for (const [r, c] of code.alignment)
    marker(ctx, pad + (c + 0.5) * m, pad + (r + 0.5) * m, m, [
      [5.7, PAPER, 1.5], [5, INK, 1.2], [3, PAPER, 0.7], [1, INK, 0.35],
    ]);

  const grow = build === undefined ? 1 : easeOut(build / 0.5);
  ctx.globalAlpha = grow;
  for (const [r, c] of [[3.5, 3.5], [3.5, n - 3.5], [n - 3.5, 3.5]])
    marker(ctx, pad + c * m, pad + r * m, m * (0.6 + 0.4 * grow), [
      [9, PAPER, 2], [7, INK, 1.8], [5, PAPER, 1.1], [3, INK, 0.8],
    ]);
  ctx.globalAlpha = 1;

  if (o.format === "stamp") perforate(ctx, size, m);
  return risk;
}

/** Bites a row of half-circles out of each edge, like a postage stamp. */
function perforate(ctx: CanvasRenderingContext2D, size: number, m: number) {
  const holes = Math.max(8, Math.round(size / (m * 2.2)));
  const step = size / holes;
  const radius = step * 0.3;
  ctx.save();
  ctx.globalCompositeOperation = "destination-out";
  ctx.beginPath();
  for (let i = 0; i <= holes; i++) {
    const p = i * step;
    for (const [x, y] of [[p, 0], [p, size], [0, p], [size, p]]) {
      ctx.moveTo(x + radius, y);
      ctx.arc(x, y, radius, 0, Math.PI * 2);
    }
  }
  ctx.fill();
  ctx.restore();
}

/** Dashed subject outline, for the preview only. `reveal` draws it in, 0-1. */
export function drawOutline(
  canvas: HTMLCanvasElement,
  code: Code,
  s: Settings,
  colour: string,
  reveal = 1,
) {
  if (s.focusShape === "none" || reveal <= 0) return;
  const ctx = canvas.getContext("2d")!;
  const m = canvas.width / (code.count + QUIET * 2);
  const area = code.count * m;
  const cx = QUIET * m + (0.5 + s.focusX / 100) * area;
  const cy = QUIET * m + (0.5 + s.focusY / 100) * area;
  const rx = (s.focusW / 200) * area;
  const ry = (s.focusH / 200) * area;
  const u = canvas.width / 900;
  ctx.save();
  ctx.beginPath();
  if (s.focusShape === "rect")
    ctx.roundRect(cx - rx, cy - ry, rx * 2, ry * 2, Math.min(rx, ry, 28 * u));
  else
    ctx.ellipse(cx, cy, rx, ry, 0, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * reveal);
  ctx.fillStyle = ctx.strokeStyle = colour;
  ctx.lineCap = "round";
  ctx.setLineDash([1 * u, 11 * u]);
  ctx.globalAlpha = 0.07 * reveal;
  ctx.fill();
  // A pale halo keeps the line visible on any picture.
  ctx.globalAlpha = 1;
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 7.5 * u;
  ctx.stroke();
  ctx.strokeStyle = colour;
  ctx.lineWidth = 4 * u;
  ctx.stroke();
  // Handles for resizing, once the outline has drawn itself in.
  if (reveal >= 1) {
    ctx.setLineDash([]);
    ctx.fillStyle = "#ffffff";
    for (const [x, y] of [[cx + rx, cy], [cx - rx, cy], [cx, cy + ry], [cx, cy - ry]]) {
      ctx.beginPath();
      ctx.roundRect(x - 10 * u, y - 10 * u, 20 * u, 20 * u, 6 * u);
      ctx.fill();
      ctx.stroke();
    }
  }
  ctx.restore();
}

/** Pixel size of the exported PNG: a whole number of pixels per module. */
export function exportSize(code: Code, scale: number) {
  const modules = code.count + QUIET * 2;
  const target = Math.max(720, modules * 18) * scale;
  const perModule = clamp(Math.round(target / modules), 1, Math.floor(10000 / modules));
  return modules * perModule;
}

type Detector = {
  detect: (source: CanvasImageSource) => Promise<{ rawValue: string }[]>;
};
type DetectorClass = {
  new (options: { formats: string[] }): Detector;
  getSupportedFormats: () => Promise<string[]>;
};

/**
 * Reads the finished code back at three sizes with the browser's own scanner.
 * Returns the sizes that worked, or null when the browser has no scanner.
 */
export async function scanCheck(
  options: Omit<DrawOptions, "size" | "format" | "build" | "cache">,
  payload: string,
): Promise<{ passed: number[]; tried: number } | null> {
  const Reader = (window as { BarcodeDetector?: DetectorClass }).BarcodeDetector;
  if (!Reader) return null;
  try {
    if (!(await Reader.getSupportedFormats()).includes("qr_code")) return null;
    const reader = new Reader({ formats: ["qr_code"] });
    const full = newCanvas(720);
    drawCode(full, { ...options, size: 720, format: "card" });
    const sizes = [360, 240, 170];
    const passed: number[] = [];
    for (const size of sizes) {
      const small = newCanvas(size);
      const ctx = small.getContext("2d")!;
      ctx.filter = "blur(0.7px)";
      ctx.drawImage(full, 0, 0, size, size);
      const found = await reader.detect(small);
      if (found.some((f) => f.rawValue === payload)) passed.push(size);
    }
    return { passed, tried: sizes.length };
  } catch {
    return null;
  }
}
