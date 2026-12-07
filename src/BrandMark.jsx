import React from "react";

export function WaveLogo({ className = "wave-logo" }) {
  return (
    <svg className={className} viewBox="0 0 64 54" role="img" aria-label="PoolTrace">
      <defs>
        <linearGradient id="waveGradient" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#B5F7D2" />
          <stop offset="0.48" stopColor="#7CE4B1" />
          <stop offset="1" stopColor="#50CBA0" />
        </linearGradient>
      </defs>
      <path d="M7 13.5C17 13.5 19.5 5.5 29.5 5.5C39 5.5 41.5 13.5 52 13.5" />
      <path d="M7 27C17 27 19.5 19 29.5 19C39 19 41.5 27 52 27" />
      <path d="M7 40.5C17 40.5 19.5 32.5 29.5 32.5C39 32.5 41.5 40.5 52 40.5" />
    </svg>
  );
}

export function MiniSolanaMark({ className = "" }) {
  return (
    <svg className={className} viewBox="0 0 30 25" aria-hidden="true">
      <path d="M5 3.5H25L21.5 7.2H1.5L5 3.5Z" />
      <path d="M5 10.8H25L21.5 14.5H1.5L5 10.8Z" />
      <path d="M5 18.1H25L21.5 21.8H1.5L5 18.1Z" />
    </svg>
  );
}
