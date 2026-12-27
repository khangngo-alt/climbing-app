import { useEffect, useState, type ReactNode } from 'react';

import { LOOPS } from '../data/media';
import { searchSongs, songList, type SongList } from '../lib/musicService';
import { useStore } from '../lib/store';
import type { LoopId, Music, Song } from '../types';
import { Button, IconButton } from './Button';
import { Icon } from './Icon';
import { PillTabs } from './SegmentedTabs';
import { SongScrubber } from './SongScrubber';

type Tab = SongList | 'saved';
const TABS: { id: Tab; label: string }[] = [
  { id: 'recommended', label: 'Recommended' },
  { id: 'trending', label: 'Trending' },
  { id: 'saved', label: 'Saved' },
];

export type PickedSong = { song: Song; startTimeSec: number; durationSec: number; previewStartSec?: number };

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
  const [tab, setTab] = useState<Tab>('recommended');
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
  const pickSong = (song: Song) => setChosen({ song, startTimeSec: 0, durationSec: 15 });

  return (
    <div role="dialog" aria-modal="true" aria-label="Add music" className="absolute inset-0 z-30 flex flex-col bg-canvas pt-safe">
      {chosen ? (
        <>
          <header className="flex min-h-13 items-center justify-between px-1">
            <IconButton icon="back" label="Back to search" onClick={() => setChosen(null)} />
            <h1 className="text-[17px] font-bold">Pick your moment</h1>
            <IconButton icon="close" label="Close music" onClick={onClose} />
          </header>
          <SongScrubber
            picked={chosen}
            onDone={(next) => {
              const { song, ...part } = next;
              const { lengthSec: _, ...facts } = song;
              onPick({ kind: 'song', ...facts, ...part }, next);
            }}
          />
        </>
      ) : (
        <>
          <div className="mb-2 flex items-center pr-1 pl-4">
            <label className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-full bg-raised px-4 text-muted">
              <Icon name="search" size={18} />
              <input
                type="search"
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Search music"
                aria-label="Search music"
                autoCorrect="off"
                className="min-w-0 flex-1 bg-transparent text-base text-chalk outline-none"
              />
            </label>
            <IconButton icon="close" label="Close music" onClick={onClose} />
          </div>
          {!term && <PillTabs label="Music" tabs={TABS} selected={tab} onSelect={setTab} panelId="song-panel" />}
          <div
            key={term ? 'search' : tab}
            id="song-panel"
            role={term ? undefined : 'tabpanel'}
            aria-labelledby={term ? undefined : `tab-${tab}`}
            className="mt-1 min-h-0 flex-1 overflow-y-auto px-2 pb-8"
          >
            {!term ? (
              <>
                {tab === 'saved' ? <Saved onPick={pickSong} /> : <ReadyList key={tab} list={tab} onPick={pickSong} />}
                {tab === 'recommended' && (
                  <>
                    <h2 className="px-2 pt-4 pb-1 text-[13px] font-semibold text-muted">Topout originals</h2>
                    {(Object.keys(LOOPS) as LoopId[]).map((id) => (
                      <Row key={id} title={LOOPS[id].title} detail={LOOPS[id].mood} onClick={() => onPick({ kind: 'loop', id }, null)} />
                    ))}
                  </>
                )}
              </>
            ) : !answer ? (
              <Note>Searching…</Note>
            ) : answer.songs === null ? (
              <Note>Couldn’t reach Apple Music search. Check your connection, then try again.</Note>
            ) : answer.songs.length === 0 ? (
              <Note>No songs found for “{term}”.</Note>
            ) : (
              <Songs songs={answer.songs} onPick={pickSong} />
            )}
          </div>
        </>
      )}
    </div>
  );
}

/** Recommended or trending songs, straight from Apple. */
function ReadyList({ list, onPick }: { list: SongList; onPick: (song: Song) => void }) {
  const [songs, setSongs] = useState<Song[] | null | undefined>(undefined); // null = couldn't load
  const [tries, setTries] = useState(0);

  useEffect(() => {
    let current = true;
    songList(list)
      .catch(() => null)
      .then((found) => current && setSongs(found));
    return () => {
      current = false;
    };
  }, [list, tries]);

  if (songs === undefined) return <Note>Loading songs…</Note>;
  if (songs === null || songs.length === 0) {
    return (
      <div className="flex flex-col items-center pb-6">
        <Note>Couldn’t load songs from Apple Music.</Note>
        <Button
          onClick={() => {
            setSongs(undefined);
            setTries(tries + 1);
          }}
        >
          Try again
        </Button>
      </div>
    );
  }
  return <Songs songs={songs} onPick={onPick} />;
}

function Saved({ onPick }: { onPick: (song: Song) => void }) {
  const { savedSongs } = useStore().state;
  return savedSongs.length === 0 ? (
    <Note>Tap the heart on a song to keep it here for your next send.</Note>
  ) : (
    <Songs songs={savedSongs} onPick={onPick} />
  );
}

function Songs({ songs, onPick }: { songs: Song[]; onPick: (song: Song) => void }) {
  const { state, dispatch } = useStore();
  return songs.map((song) => {
    const saved = state.savedSongs.some((s) => s.songId === song.songId);
    return (
      <div key={song.songId} className="flex items-center">
        <Row title={song.title} detail={song.artist} artworkUrl={song.artworkUrl} onClick={() => onPick(song)} />
        <button
          type="button"
          aria-label={`Save ${song.title}`}
          aria-pressed={saved}
          onClick={() => dispatch({ type: 'toggleSavedSong', song })}
          className={`flex size-11 shrink-0 items-center justify-center press ${saved ? 'text-accent' : 'text-muted'}`}
        >
          <Icon name="like" size={20} filled={saved} />
        </button>
      </div>
    );
  });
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
    <button type="button" onClick={onClick} className="flex min-h-15 w-full min-w-0 items-center gap-3 rounded-xl px-2 text-left active:bg-raised">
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
