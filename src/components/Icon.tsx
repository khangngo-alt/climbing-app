// Simple 24x24 line icons, drawn here so we don't ship an icon font.
const PATHS = {
  feed: 'M4 5h16M4 12h16M4 19h10',
  climb: 'M12 5v14M5 12h14',
  me: 'M4 21c0-4 4-6 8-6s8 2 8 6M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
  like: 'M12 21C5 15.500 3 12 3 8.500a4.500 4.500 0 0 1 9-1 4.500 4.500 0 0 1 9 1c0 3.500-2 7-9 12.500z',
  pin: 'M12 21c-5-5-7-8-7-11a7 7 0 0 1 14 0c0 3-2 6-7 11zM12 12a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
  pushpin: 'M9 4h6l-1 6 3 3H7l3-3zM12 13v7',
  comment: 'M20.500 11.500a8.500 8.500 0 0 1-12.300 7.600L3.500 20.500l1.400-4.700A8.500 8.500 0 1 1 20.500 11.500z',
  menu: 'M4 6h16M4 12h16M4 18h16',
  shield: 'M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z',
  block: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM6 6l12 12',
  help: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9.500 9.500a2.500 2.500 0 1 1 3.500 2.300c-.7.300-1 .8-1 1.700M12 16.500h.01',
  camera: 'M4 8h3l2-3h6l2 3h3v11H4zM12 16a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  music: 'M9 18V5l11-2v13M9 18a3 3 0 1 1-3-3 3 3 0 0 1 3 3zm11-2a3 3 0 1 1-3-3 3 3 0 0 1 3 3z',
  bell: 'M6 17V11a6 6 0 0 1 12 0v6l2 1H4zM10 21h4M12 5V3',
  send: 'M21 3L3 10l7 4 4 7zM21 3L10 14',
  back: 'M15 5l-7 7 7 7',
  minus: 'M5 12h14',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM16 16l5 5',
  lock: 'M6 11h12v9H6zM8.500 11V7.500a3.500 3.500 0 0 1 7 0V11',
  timer: 'M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 9v4l3 2M9 2h6',
  gallery: 'M4 4h16v16H4zM4 16l5-5 4 4 3-3 4 4M15 8h.01',
  soundOn: 'M4 9v6h4l5 4V5L8 9zM16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11',
  soundOff: 'M4 9v6h4l5 4V5L8 9zM17 9l5 6M22 9l-5 6',
  edit: 'M4 20l1-4L16 5l3 3L8 19zM14 7l3 3',
  tag: 'M3 11V4h7l11 11-7 7zM7 8h.01',
  hold: 'M5 14c-2-5 2-10 7-10s9 4 7 9-4 7-8 7-5-3-6-6zM12 11h.01',
  check: 'M5 12.5l5 5L19 7',
  next: 'M9 5l7 7-7 7',
  down: 'M6 9l6 6 6-6',
  friends: 'M2 20c0-4 3-5 6-5s6 1 6 5M8 12a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM16 5.5a3.5 3.5 0 0 1 0 6.5M17 15c3 0 5 1.500 5 5',
  close: 'M6 6l12 12M18 6L6 18',
  flip: 'M4 12a8 8 0 0 1 14-5l2 2M20 4v5h-5M20 12a8 8 0 0 1-14 5l-2-2M4 20v-5h5',
  play: 'M8 5l11 7-11 7z',
  pause: 'M8.500 6v12M15.500 6v12',
  bookmark: 'M6 4h12v17l-6-5-6 5z',
  info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11.500v5M12 8h.01',
  globe: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM3 12h18M12 3c3 3 4 6 4 9s-1 6-4 9c-3-3-4-6-4-9s1-6 4-9z',
  flag: 'M5 21V4h13l-3 4.500 3 4.500H5',
  trash: 'M4 7h16M9 7V4h6v3M7 7l1 13h8l1-13',
  undo: 'M9 7L4 12l5 5M4 12h11a5 5 0 0 1 0 10h-2',
};

export type IconName = keyof typeof PATHS;

export function Icon({
  name,
  size = 22,
  filled = false,
  className,
}: {
  name: IconName;
  size?: number;
  filled?: boolean;
  className?: string;
}) {
  // draws in the current text color, so style it with text-* classes
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={`shrink-0 ${className ?? ''}`} aria-hidden="true">
      <path
        d={PATHS[name]}
        stroke="currentColor"
        strokeWidth={name === 'more' ? 3 : 2}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill={filled ? 'currentColor' : 'none'}
      />
    </svg>
  );
}
