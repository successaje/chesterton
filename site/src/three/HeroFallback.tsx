/** A still, flat version of the hero scene for browsers without WebGL. */
export function HeroFallback() {
  const pickets = Array.from({ length: 19 }, (_, i) => i);
  const safe = 11;
  const review = 6;
  return (
    <svg
      className="hero-fallback"
      viewBox="0 0 960 380"
      preserveAspectRatio="xMidYMax meet"
      role="img"
      aria-label="A wooden picket fence. One picket floats away, glowing teal: safe to remove. Another carries an amber tag: under review."
    >
      <defs>
        <linearGradient id="fb-ground" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--timber-100)" stopOpacity=".9" />
          <stop offset="1" stopColor="var(--bg)" stopOpacity="0" />
        </linearGradient>
        <radialGradient id="fb-glow" cx=".5" cy=".5" r=".5">
          <stop offset="0" stopColor="#5fd0ee" stopOpacity=".55" />
          <stop offset="1" stopColor="#5fd0ee" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="480" cy="330" rx="470" ry="60" fill="url(#fb-ground)" />
      <rect x="40" y="215" width="880" height="12" rx="4" fill="var(--timber-500)" opacity=".8" />
      <rect x="40" y="275" width="880" height="12" rx="4" fill="var(--timber-500)" opacity=".8" />
      {pickets.map((i) => {
        if (i === safe) return null;
        const x = 60 + i * 46;
        return (
          <path
            key={i}
            d={`M${x} 330V196l14-18 14 18v134z`}
            fill="var(--timber-400)"
            stroke="var(--timber-600)"
            strokeOpacity=".35"
          />
        );
      })}
      <g transform={`translate(${60 + safe * 46} -46) rotate(-4 14 250)`}>
        <ellipse cx="14" cy="250" rx="70" ry="110" fill="url(#fb-glow)" />
        <path d="M0 330V196l14-18 14 18v134z" fill="#56bfdc" />
      </g>
      <g transform={`translate(${60 + review * 46 + 14} 200)`}>
        <path d="M0 0v18" stroke="#6b5235" strokeWidth="1.5" />
        <rect x="-14" y="18" width="28" height="18" rx="3" fill="#f5a524" />
        <circle cx="0" cy="23" r="2" fill="#7a3d00" />
      </g>
    </svg>
  );
}
