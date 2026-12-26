import { useEffect, useState, type ReactNode } from 'react';

import { LOOPS } from '../data/media';
import { searchSongs } from '../lib/musicService';
import type { LoopId, Music, Song } from '../types';
import { IconButton } from './Button';
import { Icon } from './Icon';
import { SongScrubber } from './SongScrubber';

export type PickedSong = { song: Song; startTimeSec: number; durationSec: number };

/** Full-screen: find a song, then choose which part of it to use. */
export function SongPicker({
  picked,
  onPick,
  onClose,
}: {
  picked: PickedSong | null;
  onPick: (music: Music, picked: PickedSong | null) => void;
  onClose: () => void;
}) {
  const [text, setText] = useState('');
  const [chosen, setChosen] = useState<PickedSong | null>(picked);
  const [result, setResult] = useState<{ term: string; songs: Song[] | null } | null>(null);
  const term = text.trim();

  useEffect(() => {
    if (!term) return;
    const request = new AbortController();
    // wait for a pause in typing
    const timer = setTimeout(() => {
      searchSongs(term, request.signal)
        .catch(() => null)
        .then((songs) => !request.signal.aborted && setResult({ term, songs }));
    }, 350);
    return () => {
      clearTimeout(timer);
      request.abort();
    };
  }, [term]);

  const answer = result?.term === term ? result : null;

  return (
    <div role="dialog" aria-modal="true" aria-label="Add music" className="absolute inset-0 z-30 flex flex-col bg-canvas pt-[env(safe-area-inset-top)]">
      <header className="flex min-h-13 items-center justify-between px-1">
        {chosen ? <IconButton icon="back" label="Back to search" onClick={() => setChosen(null)} /> : <span className="size-11" />}
        <h1 className="text-[17px] font-bold">{chosen ? 'Pick your moment' : 'Add music'}</h1>
        <IconButton icon="close" label="Close music" onClick={onClose} />
      </header>

      {chosen ? (
        <SongScrubber
          picked={chosen}
          onDone={(next) => {
            const { lengthSec: _, ...facts } = next.song;
            onPick({ kind: 'song', ...facts, startTimeSec: next.startTimeSec, durationSec: next.durationSec }, next);
          }}
        />
      ) : (
        <>
          <label className="mx-4 mb-2 flex min-h-11 items-center gap-2 rounded-xl bg-raised px-3 text-muted">
            <Icon name="search" size={18} />
            <input
              type="search"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Songs or artists"
              aria-label="Search songs"
              autoCorrect="off"
              autoFocus
              className="min-w-0 flex-1 bg-transparent text-base text-chalk outline-none"
            />
          </label>
          <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-8">
            {!term ? (
              <>
                <h2 className="px-2 pt-2 pb-1 text-[13px] font-semibold text-muted">Topout originals</h2>
                {(Object.keys(LOOPS) as LoopId[]).map((id) => (
                  <Row key={id} title={LOOPS[id].title} detail={LOOPS[id].mood} onClick={() => onPick({ kind: 'loop', id }, null)} />
                ))}
              </>
            ) : !answer ? (
              <Note>Searching…</Note>
            ) : answer.songs === null ? (
              <Note>Couldn’t reach Apple Music search. Check your connection, then try again.</Note>
            ) : answer.songs.length === 0 ? (
              <Note>No songs found for “{term}”.</Note>
            ) : (
              answer.songs.map((song) => (
                <Row
                  key={song.songId}
                  title={song.title}
                  detail={song.artist}
                  artworkUrl={song.artworkUrl}
                  onClick={() => setChosen({ song, startTimeSec: 0, durationSec: 30 })}
                />
              ))
            )}
          </div>
        </>
      )}
    </div>
  );
}

function Note({ children }: { children: ReactNode }) {
  return (
    <p role="status" className="px-6 py-12 text-center text-[15px] text-muted">
      {children}
    </p>
  );
}

function Row({ title, detail, artworkUrl, onClick }: { title: string; detail: string; artworkUrl?: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="flex min-h-15 w-full items-center gap-3 rounded-xl px-2 text-left active:bg-raised">
      {artworkUrl ? (
        <img src={artworkUrl} alt="" loading="lazy" className="size-12 shrink-0 rounded-lg bg-raised object-cover" />
      ) : (
        <span className="flex size-12 shrink-0 items-center justify-center rounded-lg bg-raised text-accent">
          <Icon name="music" />
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-semibold">{title}</span>
        <span className="block truncate text-[13px] text-muted">{detail}</span>
      </span>
    </button>
  );
}
