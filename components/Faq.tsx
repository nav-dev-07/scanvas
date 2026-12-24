"use client";

import { type CSSProperties, useRef, useState } from "react";

const items = [
  ["Does it cost anything?", "No. There is no account, watermark or trial. You download a clean PNG and it is yours."],
  ["Will my code stop working one day?", "Not because of us. Your link is written directly into the pattern, with no redirect or server in between, so the code works for as long as the page it points to does. It also means nobody counts who scans it."],
  ["Can I change the link once it is printed?", "No. With nothing in between, the link is fixed. Read it over and scan the code before you send it to print."],
  ["How do I know it will scan?", "Every change is checked, and you get a warning when the code is hard to read. Some browsers have a built-in QR reader, which gives a real test; the others give an estimate. Neither knows your printer or your light, so try the printed code with two different phones."],
  ["What kind of image works?", "One clear subject near the middle, with decent contrast. If you see a warning, raise Scan protection or lower the image opacity."],
  ["Where do my images go?", "Nowhere. They are read and drawn in your browser and never leave your device."],
  ["Can I use the codes commercially?", "Yes, as long as you have the rights to the image you put inside."],
];

const wrap = (i: number) => (i + items.length) % items.length;

/** Questions as a fan of postage stamps; the chosen one swings to the front with its answer. */
export function Faq() {
  const [front, setFront] = useState(0);
  const touchX = useRef(0);

  return (
    <section className="faq" aria-labelledby="faq-title">
      <h2 id="faq-title">Good to know</h2>
      <ul
        className="fan"
        onTouchStart={(e) => (touchX.current = e.touches[0].clientX)}
        onTouchEnd={(e) => {
          const moved = e.changedTouches[0].clientX - touchX.current;
          if (Math.abs(moved) > 40) setFront(wrap(front + (moved < 0 ? 1 : -1)));
        }}
      >
        {items.map(([question, answer], i) => {
          // Shortest way round the fan: -3 … 3, with 0 in front.
          const steps = wrap(i - front);
          const d = steps > items.length / 2 ? steps - items.length : steps;
          return (
            <li
              key={question}
              className={`stamp-card ${d === 0 ? "front" : d < 0 ? "left" : "right"}${Math.abs(d) === 3 ? " outer" : ""}`}
              style={{ "--d": d, "--a": Math.abs(d) } as CSSProperties}
            >
              <div className="stamp-face">
                <i className="stamp-eye" aria-hidden="true" />
                <div className="stamp-text">
                  <h3>
                    <button type="button" aria-expanded={d === 0} aria-controls={`faq-${i}`} onClick={() => setFront(i)}>
                      {question}
                    </button>
                  </h3>
                  <p id={`faq-${i}`} hidden={d !== 0}>{answer}</p>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
      <div className="fan-nav">
        <button type="button" aria-label="Previous question" onClick={() => setFront(wrap(front - 1))}>←</button>
        <span aria-live="polite">{front + 1} / {items.length}</span>
        <button type="button" aria-label="Next question" onClick={() => setFront(wrap(front + 1))}>→</button>
      </div>
    </section>
  );
}
