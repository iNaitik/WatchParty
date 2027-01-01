const paths = {
  film: 'M3 6h18v13H3z M3 10h18 M7 6v4m5-4v4m5-4v4',
  play: 'm8 5 11 7-11 7z',
  pause: 'M8 5v14m8-14v14',
  plus: 'M12 5v14M5 12h14',
  arrow: 'M4 12h15m-6-6 6 6-6 6',
  back: 'M20 12H5m6-6-6 6 6 6',
  ticket: 'M3 5h18v5a2 2 0 0 0 0 4v5H3v-5a2 2 0 0 0 0-4z M15 8v1m0 3v1m0 3v1',
  link: 'm9 15 6-6 M10 7l2-2a5 5 0 0 1 7 7l-2 2 M14 17l-2 2a5 5 0 0 1-7-7l2-2',
  chat: 'M4 4h16v12H9l-5 4z',
  sync: 'M4 10a8 8 0 0 1 14-4l2 2m0-5v5h-5 M20 14a8 8 0 0 1-14 4l-2-2m0 5v-5h5',
  upload: 'M12 16V3m-5 5 5-5 5 5 M4 16v5h16v-5',
  volume: 'M3 9h4l5-4v14l-5-4H3z M16 8a6 6 0 0 1 0 8 M19 5a10 10 0 0 1 0 14',
  mute: 'M3 9h4l5-4v14l-5-4H3z M16 9l5 6m0-6-5 6',
  expand: 'M9 4H4v5m11-5h5v5M4 15v5h5m6 0h5v-5',
  check: 'M20 6 9 17l-5-5',
  bolt: 'M13 2 3 14h9l-1 8 10-12h-9z',
}

export default function Icon({ name, size = 18 }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      <path d={paths[name]} />
    </svg>
  )
}
