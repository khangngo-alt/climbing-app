import { useEffect, useRef, useState } from 'react';

import { clampSegment, clock, MAX_CLIP_SEC, MIN_CLIP_SEC } from '../lib/logic';
import { canPlayFullSongs, playMusic, type MusicHandle } from '../lib/musicService';
import { Button } from './Button';
import { SongCredit } from './SongCredit';
import type { PickedSong } from './SongPicker';

/** Choose where in the song to start and how long to play, while listening. */
export function SongScrubber({ picked, onDone }: { picked: PickedSong; onDone: (picked: PickedSong) => void }) {
  const { song } = picked;
  const [segment, setSegment] = useState(() => clampSegment(picked, song.lengthSec));
  const [full, setFull] = useState<boolean | null>(null); // can this device play the whole song?
  const [playing, setPlaying] = useState(true);
  const handle = useRef<MusicHandle | null>(null);
  const { startTimeSec, durationSec } = segment;
  // a preview always starts at its own beginning, so moving the start shouldn't restart it
  const audibleStart = full ? startTimeSec : 0;

  useEffect(() => {
    void canPlayFullSongs().then(setFull);
  }, []);

  useEffect(() => {
    if (full === null || !playing) return;
    // a short wait, so dragging doesn't restart the music on every pixel
    const timer = setTimeout(() => {
      const { lengthSec: _, ...facts } = song;
      handle.current = playMusic({ kind: 'song', ...facts, startTimeSec: audibleStart, durationSec }, () => setPlaying(false));
    }, 200);
    return () => {
      clearTimeout(timer);
      handle.current?.stop();
      handle.current = null;
    };
  }, [song, full, playing, audibleStart, durationSec]);

  const change = (next: Partial<typeof segment>) => setSegment(clampSegment({ ...segment, ...next }, song.lengthSec));
  const percent = (sec: number) => `${(sec / song.lengthSec) * 100}%`;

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
          {/* the whole song, with your part lit up */}
          <div className="relative mt-2 h-10 overflow-hidden rounded-lg bg-raised" aria-hidden="true">
            <span className="absolute inset-y-0 rounded-md bg-accent" style={{ left: percent(startTimeSec), width: percent(durationSec) }} />
          </div>
          <input
            type="range"
            aria-label="Song start"
            aria-valuetext={clock(startTimeSec)}
            min={0}
            max={Math.max(0, song.lengthSec - durationSec)}
            value={startTimeSec}
            onChange={(e) => change({ startTimeSec: Number(e.target.value) })}
            className="h-11 w-full accent-accent"
          />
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
            min={MIN_CLIP_SEC}
            max={MAX_CLIP_SEC}
            value={durationSec}
            onChange={(e) => change({ durationSec: Number(e.target.value) })}
            className="h-11 w-full accent-accent"
          />
        </div>

        {full === false && (
          <p className="text-[13px] text-muted">
            You’re hearing Apple’s 30-second preview, which may be a different part of the song. Your start time is saved for when
            full songs can play in the iPhone app.
          </p>
        )}
        <SongCredit storeUrl={song.storeUrl} />
      </div>
      <footer className="flex flex-col border-t border-line px-4 pt-2.5 pb-[calc(env(safe-area-inset-bottom)+10px)]">
        <Button kind="primary" onClick={() => onDone({ song, ...segment })}>
          Use this song
        </Button>
      </footer>
    </div>
  );
}
