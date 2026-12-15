/** Chesterton's mark: three fence pickets, the middle one taller, on a rail. */
export function Logo({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="8" fill="var(--timber-600)" />
      <g fill="#fff">
        <path d="M7 13.5 9.5 10l2.5 3.5V25H7z" opacity=".85" />
        <path d="M13.5 10 16 6.5l2.5 3.5V25h-5z" />
        <path d="M20 13.5 22.5 10l2.5 3.5V25h-5z" opacity=".85" />
      </g>
      <rect x="5" y="17" width="22" height="2.6" rx="1.3" fill="var(--timber-200)" />
    </svg>
  );
}
