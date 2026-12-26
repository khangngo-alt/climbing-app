import { useEffect, useRef } from 'react';

import { moveBars, type BeatBar } from '../lib/logic';
import { musicLevels } from '../lib/musicService';

const BARS = 4;

/**
 * Bars that move with the song. When the sound can't be read (the browser hasn't been
 * tapped yet, or Apple Music is playing it) they pulse by themselves instead.
 */
export function BeatIcon({ playing }: { playing: boolean }) {
  const icon = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const el = icon.current;
    if (!el || !playing || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const bars = [...el.children] as HTMLElement[];
    // written straight to the page: re-rendering React 60 times a second would be wasteful
    let heights: BeatBar[] = [];
    const draw = () => {
      const levels = musicLevels();
      el.dataset.mode = levels ? 'live' : 'pulse';
      heights = levels ? moveBars(heights, levels) : [];
      bars.forEach((bar, i) => {
        bar.style.transform = levels ? `scaleY(${Math.max(0.15, heights[i].height)})` : '';
      });
      const beat = levels ? (heights[0].height + heights[1].height) / 2 : 0.4;
      el.style.boxShadow = `0 0 ${Math.round(beat * 22)}px rgb(245 158 11 / ${beat})`;
      frame = requestAnimationFrame(draw);
    };
    let frame = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(frame);
      delete el.dataset.mode;
      el.style.boxShadow = '';
      bars.forEach((bar) => (bar.style.transform = ''));
    };
  }, [playing]);

  return (
    <span
      ref={icon}
      data-beat
      aria-hidden="true"
      className={`group flex size-8 shrink-0 items-center justify-center gap-[2.5px] rounded-full border border-white/15 bg-black/70 backdrop-blur-md ${playing ? 'text-accent' : 'text-white/60'}`}
    >
      {Array.from({ length: BARS }, (_, i) => (
        <span
          key={i}
          className={`h-3.5 w-[2.5px] rounded-full bg-current group-data-[mode=pulse]:animate-beat ${playing ? '' : 'scale-y-40'}`}
          style={{ animationDelay: `${i * -0.17}s` }}
        />
      ))}
    </span>
  );
}
