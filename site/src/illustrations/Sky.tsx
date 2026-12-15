/** Decision Weather: clear, cloudy or stormy. */
export type SkyKind = 'clear' | 'cloudy' | 'stormy';

/** Animated weather scene for the Decision Weather header. */
export function Sky({ sky, size = 120 }: { sky: SkyKind; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 120 120"
      aria-hidden="true"
      className={`sky sky-${sky}`}
    >
      <defs>
        <radialGradient id="sun" cx=".5" cy=".5" r=".5">
          <stop offset="0" stopColor="#ffd56b" />
          <stop offset="1" stopColor="#f5a524" />
        </radialGradient>
        <linearGradient id="cloud" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--sky-cloud-top, #ffffff)" />
          <stop offset="1" stopColor="var(--sky-cloud-bottom, #dfe4ec)" />
        </linearGradient>
        <linearGradient id="storm" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#8892a6" />
          <stop offset="1" stopColor="#5b6478" />
        </linearGradient>
      </defs>
      {sky !== 'stormy' && (
        <g
          className="sky-sun"
          transform={sky === 'clear' ? 'translate(60 56)' : 'translate(42 42)'}
        >
          <g className="sky-rays">
            {Array.from({ length: 8 }, (_, i) => (
              <rect
                key={i}
                x="-2.5"
                y={sky === 'clear' ? -40 : -30}
                width="5"
                height="10"
                rx="2.5"
                fill="#f5b83d"
                transform={`rotate(${i * 45})`}
              />
            ))}
          </g>
          <circle r={sky === 'clear' ? 24 : 17} fill="url(#sun)" />
        </g>
      )}
      {sky !== 'clear' && (
        <g className="sky-cloud">
          <path
            d="M34 86h52a16 16 0 0 0 0-32 22 22 0 0 0-42-4 15 15 0 0 0-10 36z"
            fill={sky === 'stormy' ? 'url(#storm)' : 'url(#cloud)'}
            stroke={sky === 'stormy' ? 'none' : 'var(--sky-cloud-stroke, #c7cfdb)'}
            strokeWidth="1.5"
          />
        </g>
      )}
      {sky === 'stormy' && (
        <>
          <path className="sky-bolt" d="M64 84 54 102h9l-5 14 14-20h-9l6-12z" fill="#f5cd47" />
          <g className="sky-rain" stroke="#7aa7e8" strokeWidth="2.5" strokeLinecap="round">
            <path d="M40 94l-3 7" />
            <path d="M82 94l-3 7" />
            <path d="M92 92l-3 7" />
          </g>
        </>
      )}
    </svg>
  );
}
