"use client";

import { useRef } from "react";
import { clamp } from "@/lib/motion";
import { Icon } from "./Icon";

type Props = {
  label: string;
  min: number;
  max: number;
  step?: number;
  unit: "×" | "%";
  value: number;
  initial: number;
  onChange: (value: number) => void;
};

/**
 * The whole track is the handle. A mouse sets the value at once; a finger has to
 * move sideways first, so scrolling past a slider never changes it.
 */
export function Slider({ label, min, max, step = 1, unit, value, initial, onChange }: Props) {
  const track = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const drag = useRef<{ id: number; x: number; y: number; active: boolean } | null>(null);
  const text = unit === "×" ? `${value.toFixed(2)}×` : `${Math.round(value)}%`;

  const setFrom = (clientX: number) => {
    const box = track.current!.getBoundingClientRect();
    const t = clamp((clientX - box.left) / box.width, 0, 1);
    const next = Math.round((t * (max - min)) / step) * step + min;
    onChange(Number(next.toFixed(4)));
  };
  const setActive = (on: boolean) => track.current!.classList.toggle("active", on);

  return (
    <div className={value === initial ? "slider" : "slider changed"}>
      <div
        ref={track}
        className="track"
        style={{ "--p": `${((value - min) / (max - min)) * 100}%` } as React.CSSProperties}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          const mouse = e.pointerType === "mouse";
          drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, active: mouse };
          if (!mouse) return;
          e.preventDefault(); // no text selection while dragging
          input.current!.focus({ preventScroll: true, focusVisible: false } as FocusOptions);
          e.currentTarget.setPointerCapture(e.pointerId);
          setActive(true);
          setFrom(e.clientX);
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d || d.id !== e.pointerId) return;
          const dx = Math.abs(e.clientX - d.x);
          if (!d.active && dx > 6 && dx > Math.abs(e.clientY - d.y)) {
            d.active = true;
            e.currentTarget.setPointerCapture(e.pointerId);
            setActive(true);
          }
          if (d.active) setFrom(e.clientX);
        }}
        onPointerUp={(e) => {
          const d = drag.current;
          // A tap that never became a drag still sets the value.
          if (d && !d.active && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 8)
            setFrom(e.clientX);
          drag.current = null;
          setActive(false);
        }}
        onPointerCancel={() => {
          drag.current = null;
          setActive(false);
        }}
        onDoubleClick={() => onChange(initial)}
      >
        <input
          ref={input}
          type="range"
          aria-label={label}
          aria-valuetext={text}
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
        />
        <i className="ticks" aria-hidden="true" />
        <span className="track-label" aria-hidden="true">{label}</span>
        <span className="value" aria-hidden="true">{text}</span>
      </div>
      <button
        type="button"
        className="reset"
        aria-label={`Reset ${label.toLowerCase()}`}
        disabled={value === initial}
        onClick={() => onChange(initial)}
      >
        <Icon name="reset" />
      </button>
    </div>
  );
}
