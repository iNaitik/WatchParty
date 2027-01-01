export function FlameBadge({ size = 24 }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 36 36" fill="none">
      <rect width="36" height="36" rx="9" fill="#ff4d1a" />
      <path
        d="M18 7c2 4 7 7.2 7 13.3a7 7 0 1 1-14 0c0-3.2 1.7-6 3.5-7.7 0 2.5 1.7 3.4 2.7 3.4-.8-3.2-.1-6.2.8-9z"
        fill="#fff6e0"
      />
      <path
        d="M18 16.5c1.3 2 3.3 3.7 3.3 6.5a3.3 3.3 0 1 1-6.6 0c0-2 1.3-3.7 3.3-6.5z"
        fill="#ffbe2e"
      />
    </svg>
  )
}

export function ComicFlame({ className = '' }) {
  return (
    <svg className={className} aria-hidden="true" viewBox="0 0 120 130" fill="none">
      <path
        d="M62 8c6 18 26 30 26 58 0 22-16 38-36 38S16 88 16 66c0-15 8-27 16-34 0 11 7 16 12 16-4-15 4-29 18-40z"
        fill="#ff3b1d"
        stroke="#ffffff"
        strokeWidth="6"
        strokeLinejoin="round"
      />
      <path
        d="M55 44c5 11 16 18 16 34a18 18 0 1 1-36 0c0-11 8-22 20-34z"
        fill="#ffbe2e"
      />
    </svg>
  )
}
