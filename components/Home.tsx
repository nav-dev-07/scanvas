"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { gallery } from "@/lib/gallery";
import { prefersReducedMotion } from "@/lib/motion";
import { site } from "@/lib/site";
import { About } from "./About";
import { Curtain } from "./Curtain";
import { Gallery, type Arrangement } from "./Gallery";
import { Scramble } from "./Scramble";
import { Viewer } from "./Viewer";

export function Home() {
  const [stage, setStage] = useState<"loading" | "opening" | "ready">("loading");
  const [arrangement, setArrangement] = useState<Arrangement>("spiral");
  const [selected, setSelected] = useState<number | null>(null);
  const closeViewer = useCallback(() => setSelected(null), []);
  const ready = useCallback(() => setStage("ready"), []);

  // Hold the cover until most pictures are in, but never longer than two seconds.
  useEffect(() => {
    const start = performance.now();
    const timer = setInterval(() => {
      const images = [...document.querySelectorAll<HTMLImageElement>(".card img")];
      const loaded = images.filter((i) => i.complete).length / images.length;
      const waited = performance.now() - start;
      if ((loaded >= 0.8 && waited > 600) || waited > 2000 || prefersReducedMotion()) {
        clearInterval(timer);
        setStage(prefersReducedMotion() ? "ready" : "opening");
      }
    }, 80);
    return () => clearInterval(timer);
  }, []);

  const started = stage !== "loading";
  return (
    <main className={started ? "home started" : "home"}>
      <Gallery
        arrangement={arrangement}
        started={started}
        paused={selected !== null}
        onSelect={setSelected}
      />
      <div className="bar top">
        <p className="mono brand">{site.name}</p>
        <button type="button" className="skip pill mono" onClick={() => setSelected(0)}>
          Browse all {gallery.length} codes
        </button>
        <Link href="/studio" className="mono make">
          <Scramble>Make yours</Scramble>
        </Link>
      </div>
      <div className="bar bottom mono">
        <div className="arrange" role="group" aria-label="Arrangement">
          {(["spiral", "orbit"] as const).map((name) => (
            <button
              key={name}
              type="button"
              aria-pressed={arrangement === name}
              onClick={() => setArrangement(name)}
            >
              <Scramble>{name}</Scramble>
            </button>
          ))}
        </div>
        <p className="scroll-hint">Scroll to explore</p>
        <About />
      </div>
      {selected !== null && <Viewer start={selected} onClosed={closeViewer} />}
      {stage !== "ready" && <Curtain open={stage === "opening"} onDone={ready} />}
    </main>
  );
}
