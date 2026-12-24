"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { gallery } from "@/lib/gallery";
import { Scramble } from "./Scramble";

const pad = (n: number) => String(n).padStart(2, "0");

/** Full-screen look at one code, with previous and next. */
export function Viewer({ start, onClosed }: { start: number; onClosed: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [index, setIndex] = useState(start);
  const [closing, setClosing] = useState(false);
  const art = gallery[index];
  const move = (by: number) =>
    setIndex((i) => (i + by + gallery.length) % gallery.length);

  useEffect(() => {
    const dialog = ref.current!;
    if (!dialog.open) dialog.showModal();
    return () => dialog.close(); // a modal left open would block the next page
  }, []);

  useEffect(() => {
    if (!closing) return;
    const timer = setTimeout(() => {
      onClosed();
    }, 200);
    return () => clearTimeout(timer);
  }, [closing, onClosed]);

  useEffect(() => {
    // Have the neighbours ready so stepping through feels instant.
    for (const by of [1, -1])
      new Image().src = gallery[(index + by + gallery.length) % gallery.length].src;
  }, [index]);

  return (
    <dialog
      ref={ref}
      className={closing ? "viewer closing" : "viewer"}
      aria-label={art.title}
      onCancel={(e) => {
        e.preventDefault();
        setClosing(true);
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) setClosing(true);
      }}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") move(1);
        if (e.key === "ArrowLeft") move(-1);
      }}
    >
      <span className="viewer-count mono" aria-hidden="true">
        {pad(index + 1)} / {pad(gallery.length)}
      </span>
      <button type="button" className="viewer-close mono" onClick={() => setClosing(true)}>
        <Scramble>Close ×</Scramble>
      </button>
      <div className="viewer-body">
        <div className="viewer-image" key={index}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={art.src} alt={`QR code: ${art.title}`} draggable={false} />
        </div>
        <p className="viewer-title" key={`title-${index}`} aria-live="polite">
          {art.title}
        </p>
        <div className="viewer-actions">
          <button type="button" className="viewer-step mono" onClick={() => move(-1)} aria-label="Previous code">
            <Scramble>← Prev</Scramble>
          </button>
          <Link className="pill accent mono" href="/studio" onClick={onClosed}>
            <Scramble>Make one like this</Scramble>
          </Link>
          <button type="button" className="viewer-step mono" onClick={() => move(1)} aria-label="Next code">
            <Scramble>Next →</Scramble>
          </button>
        </div>
      </div>
    </dialog>
  );
}
