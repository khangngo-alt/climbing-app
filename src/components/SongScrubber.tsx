import { useEffect, useEffectEvent, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react';

import { clampSegment, clock, MIN_SONG_SEC, moveEdge, nextLength, PREVIEW_SEC } from '../lib/logic';
import { canPlayFullSongs, playMusic, WAVE_BARS, waveform, type MusicHandle } from '../lib/musicService';
import { useStore } from '../lib/store';
import { Icon } from './Icon';
import { SongCredit } from './SongCredit';
import type { PickedSong } from './SongPicker';

type Props = {
  picked: PickedSong;
  onDone: (picked: PickedSong) => void;
  onBack: () => void;
  onClose: () => void;
  /** offered when the climb already has a song */
  onRemove?: () => void;
};

const FAR_ENOUGH = 90; // pixels

/** A sheet to choose which part of a song plays, while listening. */
export function SongScrubber(props: Props) {
  const [full, setFull] = useState<boolean | null>(null); // can this device play the whole song?
  useEffect(() => {
    void canPlayFullSongs().then(setFull);
  }, []);

  const { onClose } = props;
  const onKey = useEffectEvent((event: globalThis.KeyboardEvent) => event.key === 'Escape' && onClose());
  useEffect(() => {
    const listen = (event: globalThis.KeyboardEvent) => onKey(event);
    window.addEventListener('keydown', listen);
    return () => window.removeEventListener('keydown', listen);
  }, []);

  const [pulled, setPulled] = useState(0); // how far the sheet is dragged down
  const from = useRef<number | null>(null);
  const release = () => {
    from.current = null;
    setPulled(0);
    if (pulled > FAR_ENOUGH) onClose();
  };

  return (
    <div className="absolute inset-0 z-30 flex flex-col justify-end overflow-hidden">
      <button type="button" tabIndex={-1} aria-label="Dismiss" className="absolute inset-0 animate-appear bg-black/70 motion-reduce:animate-none" onClick={onClose} />
      {full !== null && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Pick your moment"
          style={{ transform: pulled ? `translateY(${pulled}px)` : undefined }}
          className="relative mx-2 mb-2 flex max-h-[96%] animate-rise flex-col rounded-[36px] border border-line bg-card motion-reduce:animate-none"
        >
          <div
            onPointerDown={(e) => {
              from.current = e.clientY;
              e.currentTarget.setPointerCapture(e.pointerId);
            }}
            onPointerMove={(e) => from.current !== null && setPulled(Math.max(0, e.clientY - from.current))}
            onPointerUp={release}
            onPointerCancel={release}
            className="flex h-6 shrink-0 cursor-grab touch-none justify-center pt-2"
          >
            <span className="h-1 w-12 rounded-full bg-chalk/35" />
          </div>
          <Scrubber {...props} preview={!full || props.picked.previewStartSec !== undefined} />
        </div>
      )}
    </div>
  );
}

const ROUND = 'flex size-11 shrink-0 items-center justify-center rounded-full press';

/** preview: choose from Apple's excerpt, because that's all that can play. */
function Scrubber({ picked, onDone, onBack, onRemove, preview }: Props & { preview: boolean }) {
  const { state, dispatch } = useStore();
  const { song } = picked;
  const saved = state.savedSongs.some((s) => s.songId === song.songId);
  const totalSec = preview ? Math.min(PREVIEW_SEC, song.lengthSec) : song.lengthSec;
  const [segment, setSegment] = useState(() =>
    clampSegment({ startTimeSec: preview ? (picked.previewStartSec ?? 0) : picked.startTimeSec, durationSec: picked.durationSec }, totalSec),
  );
  const [playing, setPlaying] = useState(true);
  const [heardSec, setHeardSec] = useState<number | null>(null); // where the music is; null = can't tell
  const handle = useRef<MusicHandle | null>(null);
  const { startTimeSec, durationSec } = segment;
  const part = preview ? { startTimeSec: 0, previewStartSec: startTimeSec, durationSec } : segment;

  const start = useEffectEvent(() => {
    const { lengthSec: _, ...facts } = song;
    handle.current = playMusic({ kind: 'song', ...facts, ...part }, () => setPlaying(false));
    if (!playing) handle.current.pause();
  });
  // a full song has to be started again to play another part; a preview only needs to move
  const restartFor = preview ? '' : `${startTimeSec} ${durationSec}`;
  useEffect(() => {
    // a short wait, so dragging doesn't restart the music on every pixel
    const timer = setTimeout(() => start(), 200);
    return () => {
      clearTimeout(timer);
      handle.current?.stop();
      handle.current = null;
    };
  }, [song, restartFor]);
  useEffect(() => {
    if (!preview) return;
    const timer = setTimeout(() => handle.current?.move(startTimeSec, durationSec), 150);
    return () => clearTimeout(timer);
  }, [preview, startTimeSec, durationSec]);

  useEffect(() => {
    // to a tenth of a second, so this only draws again when there's something to see
    const timer = setInterval(() => {
      const at = handle.current?.position() ?? null;
      setHeardSec(at === null ? null : Math.round(at * 10) / 10);
    }, 80);
    return () => clearInterval(timer);
  }, []);

  const toggle = () => {
    if (playing) handle.current?.pause();
    else handle.current?.resume();
    setPlaying(!playing);
  };
  const playedSec = Math.min(Math.max((heardSec ?? startTimeSec) - startTimeSec, 0), durationSec);

  return (
    <div className="flex min-h-0 flex-col items-center gap-4 overflow-y-auto overflow-x-hidden px-4 pb-[calc(var(--safe-bottom)+12px)]">
      <div className="flex w-full items-start justify-between">
        <button type="button" aria-label="Back to search" onClick={onBack} className={`${ROUND} bg-raised`}>
          <Icon name="back" />
        </button>
        <img src={song.artworkUrl} alt="" className="mt-4 size-20 rounded-2xl bg-raised object-cover" />
        <button type="button" aria-label="Use this song" onClick={() => onDone({ song, ...part })} className={`${ROUND} bg-chalk text-canvas`}>
          <Icon name="check" />
        </button>
      </div>

      <div className="-mt-1 flex w-full items-center justify-center">
        {/* balances the bookmark, so the title stays centered */}
        <span className="w-11 shrink-0" />
        <div className="min-w-0 text-center">
          <h2 className="truncate text-[18px] leading-tight font-bold">{song.title}</h2>
          <p className="truncate text-[15px] text-muted">{song.artist}</p>
        </div>
        <button
          type="button"
          aria-label={`Save ${song.title}`}
          aria-pressed={saved}
          onClick={() => dispatch({ type: 'toggleSavedSong', song })}
          className={`flex size-11 shrink-0 items-center justify-center press ${saved ? 'text-accent' : 'text-muted'}`}
        >
          <Icon name="bookmark" size={20} filled={saved} />
        </button>
      </div>

      <div className="flex w-full items-center gap-3.5">
        <button
          type="button"
          aria-label={`Length: ${durationSec} seconds`}
          onClick={() => setSegment(clampSegment({ startTimeSec, durationSec: nextLength(durationSec, totalSec) }, totalSec))}
          className={`${ROUND} border-2 border-chalk/40 text-[16px] stat`}
        >
          {durationSec}
        </button>
        <input
          type="range"
          aria-label="Playback position"
          aria-valuetext={clock(startTimeSec + playedSec)}
          disabled={heardSec === null}
          min={0}
          max={durationSec}
          step={0.1}
          value={playedSec}
          onChange={(e) => {
            const sec = startTimeSec + Number(e.target.value);
            handle.current?.seek(sec);
            setHeardSec(sec);
          }}
          style={{ '--at': `${(playedSec / durationSec) * 100}%` } as CSSProperties}
          className="h-11 min-w-0 flex-1 line-range"
        />
        <button type="button" aria-label={playing ? 'Pause preview' : 'Play preview'} onClick={toggle} className={`${ROUND} bg-chalk text-canvas`}>
          <Icon name={playing ? 'pause' : 'play'} size={20} filled={!playing} />
        </button>
      </div>

      <Waveform previewUrl={preview ? song.previewUrl : null} segment={segment} totalSec={totalSec} heardSec={startTimeSec + playedSec} onChange={setSegment} />

      {onRemove && (
        <button type="button" onClick={onRemove} className="min-h-11 rounded-full bg-raised px-6 text-[15px] font-bold press">
          Remove song
        </button>
      )}

      <div className="flex flex-col items-center text-center text-[13px] text-muted">
        <p className="flex gap-1.5">
          <Icon name="info" size={16} className="mt-0.5" />
          {preview ? 'Only Apple Music’s 30-second preview plays here, not the full song.' : 'The part you pick repeats while your clip plays.'}
        </p>
        <SongCredit storeUrl={song.storeUrl} />
      </div>
    </div>
  );
}

type Segment = { startTimeSec: number; durationSec: number };
type Grab = 'start' | 'end' | 'part';

const STEPS: Record<string, number> = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageDown: -10, PageUp: 10 };
const EVEN = Array.from({ length: WAVE_BARS }, () => 0.45);

/** Everything that can play, with your part framed. Drag either handle to resize it, or the middle to slide it. */
function Waveform({
  previewUrl,
  segment,
  totalSec,
  heardSec,
  onChange,
}: {
  /** null: we have no sound to draw */
  previewUrl: string | null;
  segment: Segment;
  totalSec: number;
  heardSec: number;
  onChange: (segment: Segment) => void;
}) {
  const [bars, setBars] = useState<number[] | null>(null);
  const held = useRef<{ what: Grab; offset: number } | null>(null); // offset: seconds from what's held to the finger
  const { startTimeSec, durationSec } = segment;
  const endSec = startTimeSec + durationSec;

  useEffect(() => {
    if (!previewUrl) return;
    let current = true;
    waveform(previewUrl).then(
      (found) => current && setBars(found),
      () => {}, // the even bars stay
    );
    return () => {
      current = false;
    };
  }, [previewUrl]);

  const move = (what: Grab, sec: number) =>
    onChange(what === 'part' ? clampSegment({ startTimeSec: sec, durationSec }, totalSec) : moveEdge(segment, what, sec, totalSec));
  const at = (what: Grab) => (what === 'end' ? endSec : startTimeSec);

  const secondsAt = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    return ((e.clientX - box.left) / box.width) * totalSec;
  };
  const percent = (sec: number) => `${(sec / totalSec) * 100}%`;

  const slider = (what: Grab, label: string, min: number, max: number, text: string) => ({
    role: 'slider',
    tabIndex: 0,
    'data-grab': what,
    'aria-label': label,
    'aria-valuemin': Math.floor(min),
    'aria-valuemax': Math.floor(max),
    'aria-valuenow': Math.round(at(what)),
    'aria-valuetext': text,
    onKeyDown: (e: KeyboardEvent) => {
      const step = STEPS[e.key];
      if (!step) return;
      e.preventDefault();
      move(what, at(what) + step);
    },
  });
  const handle = 'absolute inset-y-0 flex w-3.5 items-center justify-center bg-chalk before:absolute before:inset-y-0 before:-inset-x-2';
  const grip = <span className="h-6 w-0.5 rounded-full bg-black/45" />;

  return (
    <div className="w-full px-3.5">
      <div
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          const sec = secondsAt(e);
          const what = (e.target as Element).closest<HTMLElement>('[data-grab]')?.dataset.grab as Grab | undefined;
          // outside your part: bring it to the finger
          held.current = what ? { what, offset: sec - at(what) } : { what: 'part', offset: durationSec / 2 };
          if (!what) move('part', sec - durationSec / 2);
        }}
        onPointerMove={(e) => held.current && move(held.current.what, secondsAt(e) - held.current.offset)}
        onPointerUp={() => (held.current = null)}
        onPointerCancel={() => (held.current = null)}
        data-wave={bars ? 'real' : 'even'}
        className="relative h-17 w-full cursor-grab touch-none active:cursor-grabbing"
      >
        <div aria-hidden="true" className="absolute inset-0 flex items-center justify-between">
          {(bars ?? EVEN).map((height, i) => {
            const sec = ((i + 0.5) / WAVE_BARS) * totalSec;
            const look = sec < startTimeSec || sec > endSec ? 'bg-chalk/20' : sec < heardSec ? 'bg-chalk' : 'bg-chalk/55';
            return <span key={i} style={{ height: `${12 + height * 62}%` }} className={`w-[2.5px] rounded-full ${look}`} />;
          })}
        </div>
        <div
          {...slider('part', 'Song part', 0, totalSec - durationSec, `${clock(startTimeSec)} to ${clock(endSec)}`)}
          style={{ left: percent(startTimeSec), width: percent(durationSec) }}
          className="absolute inset-y-0 border-y-[3px] border-chalk"
        />
        <div
          {...slider('start', 'Song start', 0, endSec - MIN_SONG_SEC, clock(startTimeSec))}
          style={{ right: percent(totalSec - startTimeSec) }}
          className={`${handle} cursor-ew-resize rounded-l-lg`}
        >
          {grip}
        </div>
        <div
          {...slider('end', 'Song end', startTimeSec + MIN_SONG_SEC, totalSec, clock(endSec))}
          style={{ left: percent(endSec) }}
          className={`${handle} cursor-ew-resize rounded-r-lg`}
        >
          {grip}
        </div>
      </div>
    </div>
  );
}
