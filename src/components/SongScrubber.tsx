import { useEffect, useEffectEvent, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';

import { clampSegment, clock, MAX_CLIP_SEC, MIN_SONG_SEC, PREVIEW_SEC } from '../lib/logic';
import { canPlayFullSongs, playMusic, type MusicHandle } from '../lib/musicService';
import { Button } from './Button';
import { SongCredit } from './SongCredit';
import type { PickedSong } from './SongPicker';

type Props = { picked: PickedSong; onDone: (picked: PickedSong) => void };

/** Choose where in the song to start and how long to play, while listening. */
export function SongScrubber(props: Props) {
  const [full, setFull] = useState<boolean | null>(null); // can this device play the whole song?
  useEffect(() => {
    void canPlayFullSongs().then(setFull);
  }, []);
  return full === null ? null : <Scrubber {...props} preview={!full || props.picked.previewStartSec !== undefined} />;
}

/** preview: choose from Apple's excerpt, because that's all that can play. */
function Scrubber({ picked, onDone, preview }: Props & { preview: boolean }) {
  const { song } = picked;
  const totalSec = preview ? Math.min(PREVIEW_SEC, song.lengthSec) : song.lengthSec;
  const [segment, setSegment] = useState(() =>
    clampSegment({ startTimeSec: preview ? (picked.previewStartSec ?? 0) : picked.startTimeSec, durationSec: picked.durationSec }, totalSec),
  );
  const [playing, setPlaying] = useState(true);
  const handle = useRef<MusicHandle | null>(null);
  const { startTimeSec, durationSec } = segment;
  const part = preview ? { startTimeSec: 0, previewStartSec: startTimeSec, durationSec } : segment;

  const start = useEffectEvent(() => {
    const { lengthSec: _, ...facts } = song;
    handle.current = playMusic({ kind: 'song', ...facts, ...part }, () => setPlaying(false));
  });
  // a full song has to be started again to play another part; a preview only needs to move
  const restartFor = preview ? '' : `${startTimeSec} ${durationSec}`;
  useEffect(() => {
    if (!playing) return;
    // a short wait, so dragging doesn't restart the music on every pixel
    const timer = setTimeout(() => start(), 200);
    return () => {
      clearTimeout(timer);
      handle.current?.stop();
      handle.current = null;
    };
  }, [song, playing, restartFor]);
  useEffect(() => {
    if (!preview) return;
    const timer = setTimeout(() => handle.current?.move(startTimeSec, durationSec), 150);
    return () => clearTimeout(timer);
  }, [preview, startTimeSec, durationSec]);

  const change = (next: Partial<typeof segment>) => setSegment(clampSegment({ ...segment, ...next }, totalSec));

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-5 pt-3 pb-5">
        <div className="flex items-center gap-4">
          <img src={song.artworkUrl} alt="" className="size-24 shrink-0 rounded-xl bg-raised object-cover" />
          <div className="min-w-0 flex-1">
            <h2 className="line-clamp-2 text-[20px] leading-tight font-extrabold">{song.title}</h2>
            <p className="truncate text-[15px] text-muted">{song.artist}</p>
            <Button className="mt-2" icon={playing ? undefined : 'play'} onClick={() => setPlaying(!playing)}>
              {playing ? 'Pause preview' : 'Play preview'}
            </Button>
          </div>
        </div>

        <div>
          <div className="flex justify-between text-[15px] font-bold">
            <span>Start at</span>
            <span className="tabular-nums">
              {clock(startTimeSec)} to {clock(startTimeSec + durationSec)}
            </span>
          </div>
          <SegmentBar startSec={startTimeSec} durationSec={durationSec} totalSec={totalSec} onMove={(sec) => change({ startTimeSec: sec })} />
          <div className="mt-1 flex justify-between text-[13px] text-muted tabular-nums" aria-hidden="true">
            <span>{clock(0)}</span>
            <span>{clock(totalSec)}</span>
          </div>
        </div>

        <div>
          <div className="flex justify-between text-[15px] font-bold">
            <span>Length</span>
            <span className="tabular-nums">{durationSec}s</span>
          </div>
          <input
            type="range"
            aria-label="Song length"
            aria-valuetext={`${durationSec} seconds`}
            min={MIN_SONG_SEC}
            max={Math.min(MAX_CLIP_SEC, totalSec)}
            value={durationSec}
            onChange={(e) => change({ durationSec: Number(e.target.value) })}
            className="h-11 w-full accent-accent"
          />
        </div>

        <p className="text-[13px] text-muted">
          {durationSec >= totalSec
            ? 'Shorten the length to slide it.'
            : preview
              ? 'Drag the bar to pick your part of Apple’s 30-second preview. It repeats while your clip plays.'
              : 'Drag the bar to pick your part of the song. It repeats while your clip plays.'}
        </p>
        <SongCredit storeUrl={song.storeUrl} />
      </div>
      <footer className="flex flex-col border-t border-line px-4 pt-2.5 pb-[calc(var(--safe-bottom)+10px)]">
        <Button kind="primary" onClick={() => onDone({ song, ...part })}>
          Use this song
        </Button>
      </footer>
    </div>
  );
}

const STEPS: Record<string, number> = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageDown: -10, PageUp: 10 };

/** Everything that can play, with your part as a window to drag along it. */
function SegmentBar({ startSec, durationSec, totalSec, onMove }: { startSec: number; durationSec: number; totalSec: number; onMove: (sec: number) => void }) {
  const grabbed = useRef(0); // seconds from the window's start to the finger

  const secondsAt = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    return ((e.clientX - box.left) / box.width) * totalSec;
  };
  const percent = (sec: number) => `${(sec / totalSec) * 100}%`;

  return (
    <div
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        const at = secondsAt(e);
        const inside = at >= startSec && at <= startSec + durationSec;
        // outside the window: bring it to the finger
        grabbed.current = inside ? at - startSec : durationSec / 2;
        if (!inside) onMove(at - grabbed.current);
      }}
      onPointerMove={(e) => e.currentTarget.hasPointerCapture(e.pointerId) && onMove(secondsAt(e) - grabbed.current)}
      className="relative mt-2 h-14 cursor-grab touch-none overflow-hidden rounded-xl bg-raised active:cursor-grabbing"
    >
      <div
        role="slider"
        tabIndex={0}
        aria-label="Song start"
        aria-valuemin={0}
        aria-valuemax={Math.floor(totalSec - durationSec)}
        aria-valuenow={Math.round(startSec)}
        aria-valuetext={clock(startSec)}
        onKeyDown={(e: KeyboardEvent) => {
          const step = STEPS[e.key];
          if (!step) return;
          e.preventDefault();
          onMove(startSec + step);
        }}
        style={{ left: percent(startSec), width: percent(durationSec) }}
        className="absolute inset-y-0 flex items-center justify-between rounded-xl bg-accent px-2"
      >
        <span className="h-5 w-1 rounded-full bg-black/35" />
        <span className="h-5 w-1 rounded-full bg-black/35" />
      </div>
    </div>
  );
}
