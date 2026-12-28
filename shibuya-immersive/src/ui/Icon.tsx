import type { CSSProperties } from 'react';

const paths: Record<string, React.ReactNode> = {
  arrow: <><path d="M4 12h15M13 5l7 7-7 7"/></>,
  close: <><path d="m6 6 12 12M6 18 18 6"/></>,
  eye: <><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></>,
  eyeOff: <><path d="m3 3 18 18M9.9 5.2c.7-.1 1.4-.2 2.1-.2 6.5 0 10 7 10 7a18 18 0 0 1-3.2 3.8M6.1 6.1A22 22 0 0 0 2 12s3.5 7 10 7a11 11 0 0 0 5.1-1.3M10 10a3 3 0 0 0 4 4"/></>,
  settings: <><path d="m9.4 3-.7 2.2-1.8 1-2.2-.4-2 3.4 1.5 1.8v2L2.7 15l2 3.4 2.2-.4 1.8 1 .7 2.2h4l.7-2.2 1.8-1 2.2.4 2-3.4-1.5-1.8v-2l1.5-1.8-2-3.4-2.2.4-1.8-1-.7-2.2Z"/><circle cx="11.4" cy="12.1" r="3"/></>,
  pin: <><path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 0 1 14 0Z"/><circle cx="12" cy="10" r="2.2"/></>,
  map: <><path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3V6ZM9 3v15M15 6v15"/></>,
  rain: <><path d="M6 15a4 4 0 0 1-1-7.8 6 6 0 0 1 11.5-1A4.5 4.5 0 1 1 18 15M8 17l-1 3m6-3-1 4m6-4-1 3"/></>,
  sun: <><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></>,
  blossom: <><path d="M12 12C2-1 23 1 12 12Zm0 0C21-3 27 18 12 12Zm0 0c17 3 0 18 0 0Zm0 0C16 29-4 20 12 12Zm0 0C-4 21-2 0 12 12Z"/><circle cx="12" cy="12" r="1"/></>,
  leaf: <><path d="M20 3S8 1 4 10c-4 9 9 15 13 6 2-4 3-13 3-13ZM4 21l11-11M8 17v-5m4 1h5"/></>,
  snow: <><path d="M12 2v20M3.3 7l17.4 10M3.3 17 20.7 7M9 4l3 3 3-3M9 20l3-3 3 3M3.6 10.5l4.1-1.1-1.1-4.1m10.8 13.4-1.1-4.1 4.1-1.1M3.6 13.5l4.1 1.1-1.1 4.1M17.4 5.3l-1.1 4.1 4.1 1.1"/></>,
  clock: <><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/></>,
  camera: <><path d="m7 6 1.5-3h7L17 6h4v14H3V6h4Z"/><circle cx="12" cy="12.5" r="4"/></>,
  person: <><circle cx="12" cy="5" r="2.2"/><path d="m7 21 2-8 1-4h4l1 4 2 8M9 13l-4-2m10 2 4-2M9 21l3-6 3 6"/></>,
  view: <><path d="M3 8V3h5m8 0h5v5M3 16v5h5m8 0h5v-5"/><circle cx="12" cy="12" r="3"/></>,
  graphics: <><path d="m12 2 9 5v10l-9 5-9-5V7l9-5ZM3 7l9 5 9-5M12 12v10M7.5 4.5l9 5"/></>,
  full: <><path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5"/></>,
  shrink: <><path d="M3 8h5V3m13 5h-5V3M8 21v-5H3m13 5v-5h5"/></>,
  volume: <><path d="M4 9h4l5-4v14l-5-4H4V9ZM17 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/></>,
  mute: <><path d="M4 9h4l5-4v14l-5-4H4V9Zm13 1 5 5m0-5-5 5"/></>,
  chevron: <><path d="m8 5 7 7-7 7"/></>,
  down: <><path d="m6 9 6 6 6-6"/></>,
  check: <><path d="m5 12 4 4L19 6"/></>,
  help: <><circle cx="12" cy="12" r="9"/><path d="M9.5 8a2.5 2.5 0 0 1 5 0c0 2-2.5 2-2.5 4m0 4h.01"/></>,
  pause: <><path d="M8 5v14M16 5v14"/></>,
  play: <><path d="m8 4 12 8-12 8V4Z"/></>,
  download: <><path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/></>,
  mouse: <><rect x="6" y="2" width="12" height="20" rx="6"/><path d="M12 2v7"/></>,
  walk: <><circle cx="14" cy="4" r="2"/><path d="m8 21 3-7 3 3 2 4m-5-7 2-7-4 3-2 4m6-7 3 5 4 1"/></>,
  ray: <><path d="m12 3 9 5v8l-9 5-9-5V8l9-5Zm0 9 9-4M12 12v9M3 8l9 4M3 20l18-16"/></>,
  compass: <><circle cx="12" cy="12" r="9"/><path d="m16 8-2.5 5.5L8 16l2.5-5.5L16 8Z"/></>,
  reset: <><path d="M3 9a9 9 0 1 1 1 9M3 3v6h6"/></>,
  moon: <><path d="M20.7 13.4A9 9 0 0 1 10.6 3.3a9 9 0 1 0 10.1 10.1Z"/></>,
  cross: <><path d="m5 2 17 17M2 5l17 17M12 2l10 10M2 12l10 10M19 2 2 19M22 5 5 22M12 2 2 12M22 12 12 22"/></>,
};

export function Icon({ name, size = 20, className = '', style }: { name: string; size?: number; className?: string; style?: CSSProperties }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className={className} style={style} aria-hidden="true">{paths[name] || paths.view}</svg>;
}

export function CrossingMark({ size = 29 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true"><path d="m5 4 23 23M1 8l23 23M11 1l20 20M27 4 4 27M31 8 8 31M21 1 1 21" stroke="currentColor" strokeWidth="2.5"/></svg>;
}