"use client";

import { Shader } from "./Shader";

/** Slow clouds of colour drifting over the page background. */
const FRAGMENT = `
precision highp float;
uniform vec2 uRes; uniform float uScale, uTime;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y);
}
void main(){
  vec2 uv = gl_FragCoord.xy / (uRes * uScale);
  vec2 q = uv * vec2(uRes.x / uRes.y, 1.0) * 1.15;
  float t = uTime * 0.045;
  q += 0.35 * vec2(noise(q + t), noise(q - t + 9.0));
  vec3 col = vec3(0.851, 0.910, 0.984);
  col = mix(col, vec3(0.580, 0.855, 1.000), smoothstep(0.45, 0.95, noise(q*1.3 + vec2(t, 3.0))));
  col = mix(col, vec3(0.561, 0.765, 0.984), smoothstep(0.50, 1.00, noise(q*1.2 + vec2(8.0, -t))) * 0.85);
  col = mix(col, vec3(0.690, 0.698, 0.890), smoothstep(0.45, 0.95, noise(q*1.25 + vec2(-t, 17.0))) * 0.9);
  // Colour gathers towards the edges so the headline stays on calm ground.
  float edge = smoothstep(0.15, 0.75, length((uv - 0.5) * vec2(1.1, 1.0)));
  col = mix(vec3(0.867, 0.925, 0.988), col, 0.45 + 0.55 * edge);
  col += (hash(gl_FragCoord.xy) - 0.5) * 0.012;
  gl_FragColor = vec4(col, 1.0);
}`;

const none = () => ({});

export function Aura() {
  return <Shader fragment={FRAGMENT} uniforms={none} scale={0.35} />;
}
