"use client";
import { useEffect, useRef } from "react";

const VERTEX = `
attribute vec2 corner;
void main() { gl_Position = vec4(corner, 0.0, 1.0); }
`;

// A slowly evolving height field, coloured like a thermal map and lit as if it
// were liquid: the bands flow because the field drifts through time, and the
// sheen wanders because the light circles overhead.
const FRAGMENT = `
precision highp float;
uniform vec2 uSize;
uniform float uTime;
uniform float uScroll;

vec3 gradient(vec3 p) {
  p = vec3(dot(p, vec3(127.1, 311.7, 74.7)),
           dot(p, vec3(269.5, 183.3, 246.1)),
           dot(p, vec3(113.5, 271.9, 124.6)));
  return -1.0 + 2.0 * fract(sin(p) * 43758.5453123);
}
float noise(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  vec3 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(
    mix(mix(dot(gradient(i), f),
            dot(gradient(i + vec3(1.0, 0.0, 0.0)), f - vec3(1.0, 0.0, 0.0)), u.x),
        mix(dot(gradient(i + vec3(0.0, 1.0, 0.0)), f - vec3(0.0, 1.0, 0.0)),
            dot(gradient(i + vec3(1.0, 1.0, 0.0)), f - vec3(1.0, 1.0, 0.0)), u.x), u.y),
    mix(mix(dot(gradient(i + vec3(0.0, 0.0, 1.0)), f - vec3(0.0, 0.0, 1.0)),
            dot(gradient(i + vec3(1.0, 0.0, 1.0)), f - vec3(1.0, 0.0, 1.0)), u.x),
        mix(dot(gradient(i + vec3(0.0, 1.0, 1.0)), f - vec3(0.0, 1.0, 1.0)),
            dot(gradient(i + vec3(1.0, 1.0, 1.0)), f - vec3(1.0, 1.0, 1.0)), u.x), u.y),
    u.z);
}
float field(vec2 p, float t) {
  vec2 warp = vec2(noise(vec3(p * 0.85 + 3.1, t * 0.7)),
                   noise(vec3(p * 0.85 - 7.7, t * 0.7 + 4.0)));
  vec2 q = p + 0.6 * warp;
  float n = 0.78 * noise(vec3(q * 0.95, t)) + 0.22 * noise(vec3(q * 2.1 + 5.0, t * 1.4 + 2.0));
  return 0.37 + 1.95 * n;
}
vec3 ramp(float h, vec3 base) {
  vec3 c = base;
  c = mix(c, vec3(0.14, 0.10, 0.40), smoothstep(0.41, 0.52, h) * 0.85);
  c = mix(c, vec3(0.34, 0.27, 0.94), smoothstep(0.49, 0.56, h));
  c = mix(c, vec3(0.57, 0.60, 1.00), smoothstep(0.55, 0.62, h));
  c = mix(c, vec3(0.86, 0.97, 0.93), smoothstep(0.60, 0.67, h));
  c = mix(c, vec3(0.44, 0.61, 0.14), smoothstep(0.71, 0.78, h));
  c = mix(c, vec3(1.00, 0.84, 0.52), smoothstep(0.83, 0.90, h));
  c = mix(c, vec3(1.00, 0.76, 0.40), smoothstep(0.98, 1.22, h));
  return c;
}
void main() {
  vec2 uv = gl_FragCoord.xy / uSize;
  vec2 p = (gl_FragCoord.xy - 0.5 * uSize) / min(uSize.x, uSize.y) * 1.9;
  p.y -= uScroll * 0.5;
  float t = uTime * 0.032;

  float e = 0.014;
  float h = field(p, t);
  vec2 slope = vec2(field(p + vec2(e, 0.0), t) - h, field(p + vec2(0.0, e), t) - h) / e;

  // Dark, with violet pooling toward the bottom of the screen.
  vec3 base = mix(vec3(0.055, 0.047, 0.071), vec3(0.15, 0.11, 0.33), smoothstep(0.5, -0.4, uv.y) * 0.5);
  vec3 color = ramp(h, base);

  float lit = smoothstep(0.50, 0.62, h);
  vec3 normal = normalize(vec3(-slope * 0.85, 1.0));
  float angle = uTime * 0.11;
  vec3 light = normalize(vec3(cos(angle), sin(angle), 0.8));
  float diffuse = dot(normal, light);
  float shine = pow(max(dot(normal, normalize(light + vec3(0.0, 0.0, 1.0))), 0.0), 42.0);
  color *= mix(1.0, 0.8 + 0.26 * diffuse, lit);
  color += lit * shine * 0.3 * vec3(1.0, 0.97, 0.9);

  gl_FragColor = vec4(color, 1.0);
}
`;

/** The longest canvas edge in device pixels. The field is soft, so it upscales cleanly. */
const MAX_EDGE = 960;
const FRAME_MS = 1000 / 30;

function compile(gl: WebGLRenderingContext) {
  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, VERTEX],
    [gl.FRAGMENT_SHADER, FRAGMENT],
  ] as const) {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return null;
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
    gl.STATIC_DRAW,
  );
  const corner = gl.getAttribLocation(program, "corner");
  gl.enableVertexAttribArray(corner);
  gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
  return {
    size: gl.getUniformLocation(program, "uSize"),
    time: gl.getUniformLocation(program, "uTime"),
    scroll: gl.getUniformLocation(program, "uScroll"),
  };
}

/**
 * The page backdrop. If WebGL is missing the canvas keeps its CSS gradient, and
 * for people who prefer reduced motion it paints one still frame.
 */
export default function HeatField() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const gl = canvas.getContext("webgl", {
      alpha: false,
      antialias: false,
      powerPreference: "low-power",
    });
    if (!gl) return;
    let uniforms = compile(gl);
    if (!uniforms) return;

    const still = window.matchMedia("(prefers-reduced-motion: reduce)");
    // Start somewhere new each visit so the field is never the same picture twice.
    const offset = Math.random() * 600;
    let frame = 0;
    let painted = 0;

    function paint(now: number) {
      if (!gl || !uniforms || !canvas) return;
      const scale = Math.min(
        1,
        MAX_EDGE / Math.max(canvas.clientWidth, canvas.clientHeight, 1),
      );
      const width = Math.max(1, Math.round(canvas.clientWidth * scale));
      const height = Math.max(1, Math.round(canvas.clientHeight * scale));
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
        gl.viewport(0, 0, width, height);
      }
      gl.uniform2f(uniforms.size, width, height);
      gl.uniform1f(uniforms.time, offset + (still.matches ? 0 : now / 1000));
      gl.uniform1f(
        uniforms.scroll,
        still.matches ? 0 : window.scrollY / Math.max(window.innerHeight, 1),
      );
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    function loop(now: number) {
      frame = requestAnimationFrame(loop);
      if (now - painted < FRAME_MS) return;
      painted = now;
      paint(now);
    }
    function start() {
      cancelAnimationFrame(frame);
      if (still.matches) paint(0);
      else frame = requestAnimationFrame(loop);
    }
    const repaintStill = () => {
      if (still.matches) paint(0);
    };
    const lost = (event: Event) => {
      event.preventDefault();
      cancelAnimationFrame(frame);
    };
    const restored = () => {
      uniforms = compile(gl);
      start();
    };

    start();
    still.addEventListener("change", start);
    window.addEventListener("resize", repaintStill);
    canvas.addEventListener("webglcontextlost", lost);
    canvas.addEventListener("webglcontextrestored", restored);
    return () => {
      cancelAnimationFrame(frame);
      still.removeEventListener("change", start);
      window.removeEventListener("resize", repaintStill);
      canvas.removeEventListener("webglcontextlost", lost);
      canvas.removeEventListener("webglcontextrestored", restored);
    };
  }, []);
  return <canvas ref={ref} className="heat" aria-hidden="true" />;
}
