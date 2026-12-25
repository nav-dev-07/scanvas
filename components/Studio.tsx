"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { easeOut, prefersReducedMotion, scramble } from "@/lib/motion";
import {
  DEFAULTS, FLIP_TIME, drawCode, drawOutline, encode, exportSize, normalizePayload, scanCheck,
  type Code, type FocusShape, type Format, type LayerCache, type Picture, type Settings,
} from "@/lib/qr";
import { Dropzone, type DropzoneHandle } from "./Dropzone";
import { Icon } from "./Icon";
import { Segmented } from "./Segmented";
import { Slider } from "./Slider";
import { usePreviewGestures } from "./usePreviewGestures";

type NumberKey = Exclude<keyof Settings, "focusShape">;
type Control = [key: NumberKey, label: string, min: number, max: number, step?: number];

const PICTURE: [string, Control[]][] = [
  ["Placement", [["zoom", "Zoom", 0.5, 3, 0.01], ["posX", "Position X", -100, 100], ["posY", "Position Y", -100, 100]]],
  ["Colour", [
    ["brightness", "Brightness", 0.2, 2, 0.01],
    ["contrast", "Contrast", 0.2, 2, 0.01],
    ["saturation", "Saturation", 0, 2, 0.01],
    ["imageOpacity", "Opacity", 0, 100],
  ]],
];
const SUBJECT: [string, Control[]][] = [
  ["Position", [["focusX", "Horizontal", -50, 50], ["focusY", "Vertical", -50, 50]]],
  ["Size", [["focusW", "Width", 10, 100], ["focusH", "Height", 10, 100], ["focusFeather", "Soft edge", 0, 100]]],
  ["Dots", [["focusOpacity", "On the subject", 0, 100], ["bgOpacity", "On the background", 0, 100], ["guard", "Scan protection", 0, 100]]],
];
const TABS = [
  { value: "image", label: "Image" },
  { value: "subject", label: "Subject" },
] as const;
const PREVIEW = 900;
const SEEN = "studio-intro-seen";
const ACCENT = "#346bd1";

type Status = { level: "good" | "warn" | "bad"; text: string; detail?: string };
const GOOD: Status = { level: "good", text: "" };

/** Used until (or instead of) a real check by the browser's QR reader. */
function estimate(risk: number, code: Code): Status {
  const dense = code.count > 41;
  if (risk <= 0.03 && !dense) return GOOD;
  const detail =
    `${Math.round(risk * 100)}% of the dots barely stand out from the picture.` +
    (dense ? " The link is long, so the dots are small." : "") +
    " Raise Scan protection, lower the image opacity or shorten the link. This is an estimate: test the code with your phone.";
  return risk <= 0.1
    ? { level: "warn", text: "Estimate · may be hard to scan", detail }
    : { level: "bad", text: "Estimate · likely unreadable", detail };
}

export function Studio() {
  const [link, setLink] = useState("https://example.com");
  const [settings, setSettings] = useState(DEFAULTS);
  const [picture, setPicture] = useState<Picture | null>(null);
  const [outline, setOutline] = useState(true);
  const [format, setFormat] = useState<Format>("card");
  const [scale, setScale] = useState(4);
  const [tab, setTab] = useState<"image" | "subject">("image");
  const [status, setStatus] = useState<Status>(GOOD);
  const [intro, setIntro] = useState<"waiting" | "building" | "done">("waiting");
  const [tag, setTag] = useState({ text: "Your image goes here", on: false });
  const [fileOver, setFileOver] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const downloadLabel = useRef<HTMLSpanElement>(null);
  const [downloaded, setDownloaded] = useState(false);
  const cache = useRef<LayerCache>({});
  const card = useRef<HTMLDivElement>(null);
  const dropzone = useRef<DropzoneHandle>(null);
  const drawn = useRef<Code | null>(null);
  const flip = useRef<{ from: Code; start: number } | null>(null);

  const payload = normalizePayload(link);
  const code = useMemo(() => encode(payload), [payload]);
  const size = code ? exportSize(code, scale) : 0;
  const hasArea = settings.focusShape !== "none";
  const showOutline = outline && hasArea;
  const set = (patch: Partial<Settings>) => setSettings((s) => ({ ...s, ...patch }));

  // First visit: the code builds itself. After that it is simply there.
  useEffect(() => {
    let seen = false;
    try {
      seen = localStorage.getItem(SEEN) === "1";
      localStorage.setItem(SEEN, "1");
    } catch {}
    const frame = requestAnimationFrame(() => {
      const build = !seen && !prefersReducedMotion();
      setIntro(build ? "building" : "done");
      if (!seen && !build) setTag((t) => ({ ...t, on: true }));
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    if (!tag.on) return;
    const timer = setTimeout(() => setTag((t) => ({ ...t, on: false })), 3200);
    return () => clearTimeout(timer);
  }, [tag]);

  useEffect(() => {
    if (intro !== "building" || !code) return;
    const start = performance.now() + 350;
    let frame = requestAnimationFrame(function step(now) {
      const build = Math.max(0, (now - start) / 1000);
      drawCode(canvas.current!, { code, settings: DEFAULTS, picture: null, size: PREVIEW, format: "card", build, cache: cache.current });
      drawOutline(canvas.current!, code, DEFAULTS, ACCENT, easeOut((build - 1.7) / 0.8));
      if (build < 2.6) frame = requestAnimationFrame(step);
      else {
        setIntro("done");
        setTag((t) => ({ ...t, on: true }));
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [intro, code]);

  // Redraw at most once per frame, then check that it scans once things settle.
  useEffect(() => {
    if (intro !== "done" || !code) return;
    let stale = false;
    if (drawn.current && drawn.current !== code && !prefersReducedMotion())
      flip.current = { from: drawn.current, start: performance.now() };
    drawn.current = code;
    const draw = () => {
      const f = flip.current;
      const t = f ? Math.max(0, (performance.now() - f.start) / 1000) : 0;
      if (t >= FLIP_TIME) flip.current = null;
      const risk = drawCode(canvas.current!, {
        code, settings, picture, size: PREVIEW, format, cache: cache.current,
        flip: flip.current ? { from: flip.current.from, t } : undefined,
      });
      if (showOutline) drawOutline(canvas.current!, code, settings, ACCENT);
      if (flip.current) frame = requestAnimationFrame(draw);
      return risk;
    };
    let frame = requestAnimationFrame(() => setStatus(estimate(draw(), code)));
    const timer = setTimeout(async () => {
      const result = await scanCheck({ code, settings, picture }, payload);
      if (stale || !result) return;
      if (!result.passed.length)
        setStatus({ level: "bad", text: "Checked · not readable", detail: "Your browser’s QR reader can’t read this. Raise Scan protection or shorten the link." });
      else if (result.passed.length < result.tried)
        setStatus({ level: "warn", text: `Checked · readable down to ${Math.min(...result.passed)}px`, detail: "It may struggle from far away or when printed small." });
      else setStatus(GOOD);
    }, 280);
    return () => {
      stale = true;
      cancelAnimationFrame(frame);
      clearTimeout(timer);
    };
  }, [intro, code, payload, settings, picture, format, showOutline]);

  const pop = () =>
    canvas.current!.animate(
      [{ transform: "scale(.96)", opacity: 0.6 }, { transform: "none", opacity: 1 }],
      { duration: prefersReducedMotion() ? 0 : 500, easing: "cubic-bezier(.22,1,.36,1)" },
    );
  const skipIntro = () => {
    if (intro !== "done") setIntro("done");
    if (tag.on) setTag((t) => ({ ...t, on: false }));
  };

  const gestures = usePreviewGestures({
    canvas,
    code,
    settings,
    hasPicture: !!picture,
    showOutline,
    change: (patch) => setSettings((s) => ({ ...s, ...patch(s) })),
  });

  /** The card leans towards the mouse, but lies flat while you edit or reach for the outline. */
  const lean = (e: React.PointerEvent | null) => {
    const { dataset } = canvas.current!;
    const onCard = e?.target === canvas.current;
    const flat =
      !e || e.pointerType !== "mouse" || prefersReducedMotion() ||
      "held" in dataset || (onCard && dataset.near === "true");
    const style = card.current!.style;
    let x = 0, y = 0;
    if (!flat) {
      const box = e.currentTarget.getBoundingClientRect();
      x = ((e.clientX - box.left) / box.width) * 2 - 1;
      y = ((e.clientY - box.top) / box.height) * 2 - 1;
    }
    style.setProperty("--lean-x", x.toFixed(3));
    style.setProperty("--lean-y", y.toFixed(3));
  };

  const hasFiles = (e: React.DragEvent) => e.dataTransfer.types.includes("Files");
  const dragFile = (e: React.DragEvent) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    setFileOver(true);
  };

  const download = () => {
    if (!code) return;
    if (size * size > 85e6 && !confirm(`This PNG will be ${size} × ${size} px and may use a lot of memory. Continue?`))
      return;
    const output = document.createElement("canvas");
    drawCode(output, { code, settings, picture, size, format });
    output.toBlob((blob) => {
      if (!blob) {
        setStatus({ level: "bad", text: "Too large for this browser", detail: "Choose a smaller PNG size and try again." });
        return;
      }
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `qr-${format === "stamp" ? "stamp-" : ""}${new Date().toISOString().slice(0, 10)}.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1500);
      setDownloaded(true);
    }, "image/png");
  };

  const say = (text: string) =>
    scramble(text, (v) => {
      if (downloadLabel.current) downloadLabel.current.textContent = v;
    });
  useEffect(() => {
    if (!downloaded) return;
    say("Downloaded ✓");
    const timer = setTimeout(() => {
      setDownloaded(false);
      say("Download PNG");
    }, 1700);
    return () => clearTimeout(timer);
  }, [downloaded]);

  const sliders = ([title, controls]: [string, Control[]]) => (
    <div key={title} className="sliders">
      <p className="group">{title}</p>
      {controls.map(([key, label, min, max, step]) => (
        <Slider
          key={key}
          label={label}
          min={min}
          max={max}
          step={step}
          unit={step ? "×" : "%"}
          value={settings[key]}
          initial={DEFAULTS[key]}
          onChange={(value) => set({ [key]: value })}
        />
      ))}
    </div>
  );
  const shown: Status = code
    ? status
    : { level: "bad", text: "Link too long", detail: "A QR code can’t hold this much text." };

  return (
    <div className="studio">
      <section className="link-bar" aria-label="Link" onPointerDown={skipIntro} onKeyDown={skipIntro}>
        <label htmlFor="link">Link</label>
        <input
          id="link"
          className="text mono"
          type="text"
          inputMode="url"
          enterKeyHint="done"
          autoCapitalize="off"
          autoCorrect="off"
          autoComplete="off"
          spellCheck={false}
          placeholder="https://"
          value={link}
          onChange={(e) => setLink(e.target.value)}
        />
        <span className="muted density">
          {code ? `${code.count}×${code.count}${code.count > 33 ? " · shorten the link" : ""}` : "too much text"}
        </span>
      </section>

      <section
        className={fileOver ? "stage file-over" : "stage"}
        aria-label="Preview"
        onPointerMove={lean}
        onPointerDown={lean}
        onPointerLeave={() => lean(null)}
        onDragEnter={dragFile}
        onDragOver={dragFile}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setFileOver(false);
        }}
        onDrop={(e) => {
          if (!hasFiles(e)) return;
          e.preventDefault();
          setFileOver(false);
          skipIntro();
          setTab("image"); // where the file's name, or what went wrong, is shown
          dropzone.current!.load(e.dataTransfer.files[0]);
        }}
      >
        <div className="stage-head mono">
          <div className={`status ${shown.level}`} role="status" title={shown.detail}>
            {shown.text}
          </div>
        </div>
        <div className="canvas-wrap">
          <div className="code-box">
            <div ref={card} className="code-lean">
              <canvas
                ref={canvas}
                width={PREVIEW}
                height={PREVIEW}
                role="img"
                aria-label={`QR code for ${payload}`}
                className={`${format === "stamp" ? "stamp" : ""} ${hasArea || picture ? "draggable" : ""} ${code ? "" : "invalid"}`}
                {...gestures}
                onPointerDown={(e) => {
                  skipIntro();
                  gestures.onPointerDown(e);
                }}
              />
            </div>
          </div>
          <span className={tag.on || fileOver ? "intro-tag mono on" : "intro-tag mono"} aria-hidden="true">
            {fileOver ? "Drop it" : tag.text}
          </span>
        </div>
      </section>

      <section className="tune" aria-label="Adjust" onPointerDown={skipIntro} onKeyDown={skipIntro}>
        <Segmented label="Settings" options={[...TABS]} value={tab} onChange={setTab} />
        <div className="tune-body" hidden={tab !== "image"}>
          <Dropzone
            ref={dropzone}
            onPicture={(p) => {
              skipIntro();
              setPicture(p);
              if (!p) return;
              pop();
              const touch = window.matchMedia("(pointer: coarse)").matches;
              setTag({ text: `Drag to move · ${touch ? "pinch" : "scroll"} to zoom`, on: true });
            }}
          />
          {PICTURE.map(sliders)}
        </div>
        <div className="tune-body" hidden={tab !== "subject"}>
          <p className="muted hint">
            Mark what matters most in your image. The dots go lighter there so it shows through.{" "}
            <span>Drag the outline on the preview to move it, or its handles to resize it.</span>
          </p>
          <p className="group">Area</p>
          <Segmented<FocusShape>
            label="Subject area shape"
            options={[
              { value: "ellipse", label: "Ellipse" },
              { value: "rect", label: "Rectangle" },
              { value: "none", label: "Off" },
            ]}
            value={settings.focusShape}
            onChange={(focusShape) => set({ focusShape })}
          />
          <label className={hasArea ? "switch" : "switch off"}>
            <span>
              Show outline <small className="muted">preview only</small>
            </span>
            <input
              type="checkbox"
              role="switch"
              checked={showOutline}
              disabled={!hasArea}
              onChange={(e) => setOutline(e.target.checked)}
            />
            <i aria-hidden="true" />
          </label>
          <div className={hasArea ? "subject" : "subject off"} inert={!hasArea}>
            {SUBJECT.map(sliders)}
          </div>
        </div>
      </section>

      <section className="export" aria-label="Export">
        <Segmented<Format>
          className="format"
          label="Format"
          options={[
            { value: "card", label: "Card" },
            { value: "stamp", label: "Stamp" },
          ]}
          value={format}
          onChange={(value) => {
            skipIntro();
            setFormat(value);
            pop();
          }}
        />
        <Segmented
          className="scale"
          label="PNG size"
          options={[1, 2, 4, 6, 8].map((value) => ({ value, label: `${value}×` }))}
          value={scale}
          onChange={setScale}
        />
        <span className="png-size mono muted">
          {code ? `${size.toLocaleString("en-US")} px` : "—"}
        </span>
        <button
          type="button"
          className={downloaded ? "pill accent mono download done" : "pill accent mono download"}
          disabled={!code}
          onClick={download}
          onPointerEnter={() => !downloaded && say("Download PNG")}
        >
          <Icon name="download" />
          <span ref={downloadLabel}>Download PNG</span>
        </button>
      </section>
    </div>
  );
}
