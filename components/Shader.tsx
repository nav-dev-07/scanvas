"use client";

import { useEffect, useRef } from "react";
import { prefersReducedMotion } from "@/lib/motion";

export type Uniforms = Record<string, number | number[]>;

type Props = {
  fragment: string;
  /** Called every frame with seconds since start. */
  uniforms: (time: number, width: number, height: number) => Uniforms;
  /** Render resolution relative to CSS pixels; soft shaders can go low. */
  scale?: number;
  fps?: number;
  className?: string;
};

const VERTEX = "attribute vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }";

/** A full-size canvas painted by one fragment shader. Decorative only. */
export function Shader({ fragment, uniforms, scale = 0.5, fps = 30, className }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current!;
    const gl = canvas.getContext("webgl", { antialias: false, powerPreference: "low-power" });
    if (!gl) return;
    gl.getExtension("OES_standard_derivatives");
    const program = gl.createProgram()!;
    for (const [type, source] of [
      [gl.VERTEX_SHADER, VERTEX],
      [gl.FRAGMENT_SHADER, fragment],
    ] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const position = gl.getAttribLocation(program, "p");
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);

    const paint = (time: number) => {
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      const pw = Math.max(1, Math.round(w * scale));
      const ph = Math.max(1, Math.round(h * scale));
      if (canvas.width !== pw || canvas.height !== ph) {
        canvas.width = pw;
        canvas.height = ph;
        gl.viewport(0, 0, pw, ph);
      }
      const values: Uniforms = { uRes: [w, h], uScale: scale, uTime: time, ...uniforms(time, w, h) };
      for (const [name, value] of Object.entries(values)) {
        const at = gl.getUniformLocation(program, name);
        if (typeof value === "number") gl.uniform1f(at, value);
        else if (value.length === 2) gl.uniform2fv(at, value);
        else gl.uniform3fv(at, value);
      }
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };

    canvas.style.opacity = "1";
    if (prefersReducedMotion()) {
      const still = () => paint(20);
      still();
      window.addEventListener("resize", still);
      return () => window.removeEventListener("resize", still);
    }
    const start = performance.now();
    let last = 0;
    let frame = requestAnimationFrame(function step(now) {
      frame = requestAnimationFrame(step);
      if (now - last < 1000 / fps - 2) return;
      last = now;
      paint((now - start) / 1000);
    });
    return () => cancelAnimationFrame(frame);
  }, [fragment, uniforms, scale, fps]);

  return <canvas ref={ref} aria-hidden="true" className={`shader ${className ?? ""}`} />;
}
