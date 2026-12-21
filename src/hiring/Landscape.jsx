import React from "react";
// Isometric paper steps, built from one tread and two visible faces.
export function Landscape() {
  return (
    <svg
      aria-hidden="true"
      className="landscape"
      viewBox="0 0 680 440"
      fill="none"
    >
      <defs>
        <linearGradient id="side" x2=".9" y2="1">
          <stop stopColor="#8188ff" />
          <stop offset="1" stopColor="#4146b1" />
        </linearGradient>
        <linearGradient id="riser" x2="0" y2="1">
          <stop stopColor="#fff" />
          <stop offset="1" stopColor="#b6c2ff" />
        </linearGradient>
        <linearGradient id="tread" x2="1" y2="0">
          <stop stopColor="#deeaff" />
          <stop offset="1" stopColor="#fff" />
        </linearGradient>
        <linearGradient id="banner">
          <stop stopColor="#333ec0" />
          <stop offset=".48" stopColor="#655fff" />
          <stop offset="1" stopColor="#323cc7" />
        </linearGradient>
        <pattern id="lines" width="5" height="5" patternUnits="userSpaceOnUse">
          <path d="M1 0V5" stroke="#3744b4" strokeOpacity=".23" />
        </pattern>
      </defs>
      <circle cx="420" cy="210" r="181" fill="#f8faff" opacity=".57" />
      {[0, 1, 2].map((i) => (
        <circle
          key={i}
          cx="420"
          cy="210"
          r={202 + 22 * i}
          stroke="#fff"
          opacity=".52"
        />
      ))}
      <path
        d="M10 340Q70 160 257 212T580 70"
        stroke="#6476d8"
        strokeWidth="1.5"
        strokeDasharray="5 7"
      />
      {[0, 1, 2, 3, 4, 5, 6].map((i) => (
        <g
          key={i}
          transform={"translate(" + (30 + i * 63) + " " + (420 - i * 46) + ")"}
        >
          <path d="M0 0l63 -26 147 52 -63 26z" fill="url(#tread)" />
          <path d="M0 0l147 52v340L0 335z" fill="url(#riser)" />
          <path d="M147 52l63 -26v345l-63 26z" fill="url(#side)" />
          <path d="M147 52l63 -26v345l-63 26z" fill="url(#lines)" />
        </g>
      ))}
      <path d="M502 153L574 140l-8 -3 -68 14" fill="#6670d6" opacity=".35" />
      <path
        d="M500 152V31"
        stroke="#252956"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <circle cx="500" cy="29" r="4.5" fill="#252956" />
      <path
        d="M502 37c37 -27 63 24 109 -3l-18 28 17 23c-46 27-72-24-108 3z"
        fill="url(#banner)"
      />
      <path
        d="M524 54l9 10 18-17"
        stroke="white"
        strokeWidth="5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {[
        [220, 134, 1],
        [330, 72, 0.57],
        [632, 204, 0.7],
        [108, 288, 0.55],
      ].map(([x, y, s]) => (
        <path
          key={x}
          transform={"translate(" + x + " " + y + ") scale(" + s + ")"}
          d="M0 -17Q2 -2 16 0Q2 2 0 17Q-2 2-16 0Q-2-2 0-17"
          fill="#4146bf"
        />
      ))}
      <g transform="translate(260 140) rotate(-14)">
        <path d="M0 0L110 -35 50 41 35 12Z" fill="#fff" />
        <path d="M35 12L110 -35 50 20 32 40Z" fill="#6574e4" />
        <path d="M50 20L50 41 110 -35" fill="#c2cdff" />
        <path d="M32 40L50 20V33Z" fill="#3b47af" />
      </g>
    </svg>
  );
}
