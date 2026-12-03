"use client";
import { useId, useState } from "react";
import { ArrowUpRight, MapPin, Music2 } from "lucide-react";

function contour(cx: number, cy: number, r: number, phase: number) {
  let d = "";
  for (let i = 0; i <= 160; i++) {
    const t = (i / 160) * Math.PI * 2;
    const wave =
      1 + 0.12 * Math.sin(3 * t + phase) + 0.055 * Math.cos(5 * t - phase);
    const x = cx + Math.cos(t) * r * wave;
    const y = cy + Math.sin(t) * r * wave * 1.08;
    d += `${i ? "L" : "M"}${x.toFixed(2)},${y.toFixed(2)} `;
  }
  return d + "Z";
}
export default function TwinAtlas() {
  const [connected, setConnected] = useState(false);
  const id = useId().replaceAll(":", "");
  return (
    <div className={`twin-atlas ${connected ? "is-connected" : ""}`}>
      <div className="atlas-top">
        <span>ONE WORLD. TWO OF YOU.</span>
        <span>2026</span>
      </div>
      <svg
        className="atlas-lines"
        viewBox="0 0 620 650"
        role="img"
        aria-label="Two topographic listening landscapes connect across the world"
      >
        <defs>
          <clipPath id={id}>
            <rect width="620" height="650" rx="0" />
          </clipPath>
        </defs>
        <g clipPath={`url(#${id})`}>
          <g className="contour-one">
            {Array.from({ length: 22 }, (_, i) => (
              <path
                key={i}
                d={contour(165, 235, 31 + i * 12, 0.7)}
                fill="none"
                stroke="currentColor"
                strokeWidth={i % 4 === 0 ? 1.4 : 0.8}
              />
            ))}
          </g>
          <g className="contour-two">
            {Array.from({ length: 19 }, (_, i) => (
              <path
                key={i}
                d={contour(458, 449, 25 + i * 11, 2.1)}
                fill="none"
                stroke="currentColor"
                strokeWidth={i % 4 === 0 ? 1.4 : 0.8}
              />
            ))}
          </g>
          <path
            className="connection-path"
            d="M165 235 C345 130 260 525 458 449"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeDasharray="5 7"
            fill="none"
          />
          <circle cx="165" cy="235" r="9" fill="currentColor" />
          <circle cx="458" cy="449" r="9" fill="currentColor" />
        </g>
      </svg>
      <div className="atlas-label you-label">
        <span className="map-tag">
          <MapPin size={12} /> YOU
        </span>
        <span>Always on repeat.</span>
      </div>
      <div className="atlas-label twin-label">
        <span className="map-tag">
          YOUR TWIN <Music2 size={12} />
        </span>
        <span>Somewhere out there.</span>
      </div>
      <button
        className="atlas-record"
        aria-pressed={connected}
        onClick={() => setConnected(!connected)}
      >
        <span className="record-disc">
          <span />
        </span>
        <span>
          <small>
            {connected ? "SAME SONG. DIFFERENT WORLD." : "A LITTLE PREVIEW"}
          </small>
          <strong>
            {connected
              ? "Funny how music finds us."
              : "Two strangers. One frequency."}
          </strong>
          <span>
            {connected
              ? "Illustrative connection — your real matches come next."
              : "Tap to make a connection"}{" "}
            <ArrowUpRight size={14} />
          </span>
        </span>
      </button>
      <div className="atlas-bottom">
        <span>FOLLOW THE FREQUENCY</span>
        <span>↗</span>
      </div>
    </div>
  );
}
