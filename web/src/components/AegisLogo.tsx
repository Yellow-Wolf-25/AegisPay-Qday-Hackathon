import React from "react";

interface AegisLogoProps {
  size?: number;
  inverted?: boolean;
}

export function AegisLogo({ size = 28, inverted = false }: AegisLogoProps) {
  const outerFill = inverted ? "#1F1E1B" : "#141413";
  const innerFacet = "#2A2823";
  const keystone = "#E5B84B";
  const glyph = "#FAF8F3";

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect width="32" height="32" rx="8" fill={outerFill} />
      <rect
        x="0.75"
        y="0.75"
        width="30.5"
        height="30.5"
        rx="7.25"
        stroke={inverted ? "rgba(229,184,75,0.35)" : "rgba(255,255,255,0.14)"}
        strokeWidth="1.5"
      />
      <path
        d="M16 5.5L24.5 9.25V16.2C24.5 21.15 20.92 25.35 16 26.75C11.08 25.35 7.5 21.15 7.5 16.2V9.25L16 5.5Z"
        fill={innerFacet}
      />
      <path
        d="M16 5.5L24.5 9.25L16 13L7.5 9.25L16 5.5Z"
        fill={keystone}
      />
      <path
        d="M16 11.2L20.6 20.8H18.15L17.2 18.7H14.8L13.85 20.8H11.4L16 11.2ZM16 14.65L15.32 16.85H16.68L16 14.65Z"
        fill={glyph}
      />
    </svg>
  );
}
