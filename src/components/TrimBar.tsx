import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';

import { clampTrim, clock, MAX_CLIP_SEC, MIN_CLIP_SEC } from '../lib/logic';
import { readFrames } from '../lib/videoInfo';
import type { Trim } from '../types';

const FRAMES = 8;

/** Pick the 15 to 30 seconds worth keeping by dragging either end. */
export function TrimBar({ src, seconds, trim, onChange }: { src: string; seconds: number; trim: Trim; onChange: (trim: Trim) => void }) {
  const bar = useRef<HTMLDivElement>(null);
  const [frames, setFrames] = useState<string[]>([]);

  useEffect(() => {
    const stop = new AbortController();
    setFrames([]);
    void readFrames(src, seconds, FRAMES, (url) => setFrames((all) => [...all, url]), stop.signal);
    return () => stop.abort();
  }, [src, seconds]);

  if (seconds <= MIN_CLIP_SEC) {
    return <p className="text-center text-[13px] text-muted">{clock(seconds)} clip. Under {MIN_CLIP_SEC}s, so all of it is used.</p>;
  }

  const move = (side: 'start' | 'end', to: number) =>
    onChange(clampTrim(side === 'start' ? { ...trim, startSec: to } : { ...trim, endSec: to }, seconds, side));

  const handle = (side: 'start' | 'end') => {
    const at = side === 'start' ? trim.startSec : trim.endSec;
    return (
      <div
        role="slider"
        tabIndex={0}
        aria-label={side === 'start' ? 'Clip start' : 'Clip end'}
        aria-valuemin={0}
        aria-valuemax={Math.round(seconds)}
        aria-valuenow={Math.round(at)}
        aria-valuetext={clock(at)}
        onPointerDown={(e: PointerEvent<HTMLDivElement>) => e.currentTarget.setPointerCapture(e.pointerId)}
        onPointerMove={(e: PointerEvent<HTMLDivElement>) => {
          if (!bar.current || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
          const box = bar.current.getBoundingClientRect();
          move(side, ((e.clientX - box.left) / box.width) * seconds);
        }}
        onKeyDown={(e: KeyboardEvent) => {
          const step = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key];
          if (!step) return;
          e.preventDefault();
          move(side, at + step);
        }}
        style={{ left: `${(at / seconds) * 100}%` }}
        // a 44px target around a slim visible grip
        className="absolute inset-y-0 z-10 flex w-11 -translate-x-1/2 cursor-ew-resize touch-none items-center justify-center"
      >
        <span className="h-full w-3 rounded-md bg-accent" />
      </div>
    );
  };

  return (
    <div className="flex flex-col gap-1.5">
      <div className="px-2">
        <div ref={bar} role="group" aria-label="Trim clip" className="relative h-13">
          <div className="flex size-full overflow-hidden rounded-lg bg-raised">
            {frames.map((url, i) => (
              <img key={i} src={url} alt="" draggable={false} className="h-full min-w-0 object-cover" style={{ width: `${100 / FRAMES}%` }} />
            ))}
          </div>
          <div className="absolute inset-y-0 left-0 rounded-l-lg bg-black/65" style={{ width: `${(trim.startSec / seconds) * 100}%` }} />
          <div className="absolute inset-y-0 right-0 rounded-r-lg bg-black/65" style={{ width: `${(1 - trim.endSec / seconds) * 100}%` }} />
          <div
            className="pointer-events-none absolute inset-y-0 border-y-3 border-accent"
            style={{ left: `${(trim.startSec / seconds) * 100}%`, right: `${(1 - trim.endSec / seconds) * 100}%` }}
          />
          {handle('start')}
          {handle('end')}
        </div>
      </div>
      <p className="text-center text-[13px] text-muted tabular-nums">
        {clock(trim.startSec)} to {clock(trim.endSec)} · {Math.round(trim.endSec - trim.startSec)}s of {MIN_CLIP_SEC}–{MAX_CLIP_SEC}s
      </p>
    </div>
  );
}
