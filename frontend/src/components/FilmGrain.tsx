export function FilmGrain() {
  return (
    <svg
      className="print-hidden pointer-events-none fixed inset-0 w-full h-full z-50"
      style={{ opacity: 'var(--grade-grain-opacity, 0.032)' }}
      aria-hidden="true"
    >
      <filter id="briefready-grain">
        <feTurbulence
          type="fractalNoise"
          baseFrequency="0.82"
          numOctaves="3"
          stitchTiles="stitch"
        />
      </filter>
      <rect width="100%" height="100%" filter="url(#briefready-grain)" />
    </svg>
  );
}
