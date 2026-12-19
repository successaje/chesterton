import type { SVGProps } from 'react';

/**
 * "Post", Chesterton's character: a small wooden fence post with a sign.
 * Moods change the face and the sign so empty states and results feel alive
 * without stock art. Pure SVG, coloured by CSS variables for light and dark.
 */
export type Mood = 'calm' | 'happy' | 'alert' | 'thinking' | 'sleepy';

interface Props extends SVGProps<SVGSVGElement> {
  mood?: Mood;
  size?: number;
  sign?: string;
}

export function Post({ mood = 'calm', size = 96, sign, ...rest }: Props) {
  const eyes = {
    calm: (
      <>
        <circle cx="41" cy="52" r="3" />
        <circle cx="55" cy="52" r="3" />
      </>
    ),
    happy: (
      <>
        <path d="M37.5 53c1.5-3 5.5-3 7 0" />
        <path d="M51.5 53c1.5-3 5.5-3 7 0" />
      </>
    ),
    alert: (
      <>
        <circle cx="41" cy="51" r="3.6" />
        <circle cx="55" cy="51" r="3.6" />
      </>
    ),
    thinking: (
      <>
        <circle cx="42" cy="50" r="3" />
        <circle cx="56" cy="50" r="3" />
      </>
    ),
    sleepy: (
      <>
        <path d="M37.5 52h7" />
        <path d="M51.5 52h7" />
      </>
    ),
  }[mood];
  const mouth = {
    calm: <path d="M44 60c2 1.6 6 1.6 8 0" />,
    happy: <path d="M42.5 59c2.6 4 8.4 4 11 0" />,
    alert: <ellipse cx="48" cy="61" rx="2.6" ry="3.2" />,
    thinking: <path d="M45 61h6" />,
    sleepy: <path d="M45 61c2 .8 4 .8 6 0" />,
  }[mood];

  return (
    <svg width={size} height={size} viewBox="0 0 96 96" fill="none" aria-hidden="true" {...rest}>
      <ellipse cx="48" cy="90" rx="22" ry="3.5" fill="var(--ds-background-neutral, #091e420f)" />
      {/* rails behind */}
      <rect x="4" y="44" width="88" height="7" rx="2" fill="var(--timber-200)" opacity=".55" />
      <rect x="4" y="66" width="88" height="7" rx="2" fill="var(--timber-200)" opacity=".55" />
      {/* post */}
      <path d="M30 30 48 16l18 14v58H30z" fill="var(--timber-400)" />
      <path d="M48 16 66 30v58h-6V33.5L48 24z" fill="var(--timber-500)" opacity=".55" />
      <path
        d="M36 40v42M58 44v30"
        stroke="var(--timber-500)"
        strokeWidth="1.5"
        strokeLinecap="round"
        opacity=".5"
      />
      {/* cheeks */}
      <circle cx="36.5" cy="58" r="3" fill="#ef8b6b" opacity={mood === 'happy' ? 0.55 : 0.3} />
      <circle cx="59.5" cy="58" r="3" fill="#ef8b6b" opacity={mood === 'happy' ? 0.55 : 0.3} />
      {/* face */}
      <g
        fill="var(--timber-900)"
        stroke="var(--timber-900)"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {eyes}
      </g>
      <g
        stroke="var(--timber-900)"
        fill={mood === 'alert' ? 'var(--timber-900)' : 'none'}
        strokeWidth="2.2"
        strokeLinecap="round"
      >
        {mouth}
      </g>
      {mood === 'thinking' && (
        <g fill="var(--timber-400)">
          <circle cx="73" cy="22" r="2" />
          <circle cx="79" cy="14" r="3" />
          <circle cx="87" cy="5" r="4" />
        </g>
      )}
      {mood === 'sleepy' && (
        <text
          x="66"
          y="22"
          fontSize="12"
          fontWeight="700"
          fill="var(--text-subtlest)"
          fontFamily="var(--font-sans)"
        >
          z
        </text>
      )}
      {sign && (
        <g transform="rotate(-6 70 72)">
          <path d="M62 64v18" stroke="var(--timber-700)" strokeWidth="2" />
          <rect
            x="54"
            y="58"
            width="36"
            height="14"
            rx="3"
            fill="var(--surface-raised, #fff)"
            stroke="var(--timber-700)"
            strokeWidth="1.5"
          />
          <text
            x="72"
            y="68.5"
            textAnchor="middle"
            fontSize="7.5"
            fontWeight="750"
            fill="var(--timber-700)"
            fontFamily="var(--font-sans)"
            letterSpacing=".04em"
          >
            {sign}
          </text>
        </g>
      )}
    </svg>
  );
}
