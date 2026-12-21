import React from "react";

// Layered Bézier curves keep the same silhouette at any display size.
const paths = Array.from({ length: 49 }, (_, i) => {
  const t = i / 48;
  return `M-10 ${115 + 26 * t} C78 ${120 - 63 * t} 98 ${110 + 215 * t} 186 ${66 + 82 * t} S293 ${295 - 418 * t} 398 ${129 - 50 * t} S515 ${62 + 170 * t} 626 ${122 - 23 * t}`;
});
export function Voiceprint() {
  return (
    <svg
      aria-hidden="true"
      className="voiceprint"
      viewBox="0 -45 610 310"
      preserveAspectRatio="none"
      fill="none"
    >
      {paths.map((d, i) => (
        <path
          key={i}
          d={d}
          stroke="currentColor"
          strokeWidth={i % 5 === 0 ? 1.3 : 0.85}
          opacity={0.23 + i * 0.014}
        />
      ))}
    </svg>
  );
}
