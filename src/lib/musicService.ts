// The only file that knows where songs come from and what plays them.
//
// In a browser: Apple's iTunes Search API finds songs, and we stream its 30-second
// preview. We don't know which part of the song Apple chose for the preview, so it
// always plays from its own 0:00, whatever start time was picked.
//
// In the iPhone app: if a Capacitor plugin called "TopoutMusic" exists, it is used
// instead. It hasn't been written yet. It needs these methods (Swift, MusicKit):
//   search({ term, limit })  -> { songs: Song[] }     MusicCatalogSearchRequest
//   status()                 -> { canPlayCatalogContent }   MusicSubscription.current
//   play({ songId, startTimeSec, durationSec })       ApplicationMusicPlayer; repeats
//                                                     that segment until stopped
//   pause(), resume(), stop()
// Register it with registerPlugin('TopoutMusic') so it appears on Capacitor.Plugins.
// People without a subscription get the preview, same as in a browser.
import { LOOPS } from '../data/media';
import type { Music, Song } from '../types';
import { parseSongs } from './logic';

type TopoutMusicPlugin = {
  search(options: { term: string; limit: number }): Promise<{ songs: Song[] }>;
  status(): Promise<{ canPlayCatalogContent: boolean }>;
  play(options: { songId: string; startTimeSec: number; durationSec: number }): Promise<void>;
  pause(): Promise<void>;
  resume(): Promise<void>;
  stop(): Promise<void>;
};

const native = () =>
  (window as { Capacitor?: { Plugins?: { TopoutMusic?: TopoutMusicPlugin } } }).Capacitor?.Plugins?.TopoutMusic;

export type PlayableMusic = Extract<Music, { kind: 'loop' | 'song' }>;

export const isPlayable = (music: Music): music is PlayableMusic => music.kind === 'loop' || music.kind === 'song';

// ------------------------------------------------------------------ search

const LIMIT = 25;
const found = new Map<string, Song[]>(); // Apple limits how often you can ask

export async function searchSongs(text: string, signal: AbortSignal): Promise<Song[]> {
  const term = text.trim().toLowerCase();
  const cached = found.get(term);
  if (cached) return cached;
  let songs: Song[] | null = null;
  try {
    songs = (await native()?.search({ term, limit: LIMIT }))?.songs ?? null;
  } catch {
    // not signed in to Apple Music: use the public search below
  }
  if (!songs) {
    const query = new URLSearchParams({ term, media: 'music', entity: 'song', limit: String(LIMIT) });
    const response = await fetch(`https://itunes.apple.com/search?${query}`, { signal });
    if (!response.ok) throw new Error(`Song search failed (${response.status})`);
    songs = parseSongs(await response.json());
  }
  found.set(term, songs);
  return songs;
}

/** True when whole songs can play (iPhone app plus an Apple Music subscription). */
export async function canPlayFullSongs(): Promise<boolean> {
  try {
    return (await native()?.status())?.canPlayCatalogContent ?? false;
  } catch {
    return false;
  }
}

// ------------------------------------------------------------------ playing

export type MusicHandle = { pause: () => void; resume: () => void; stop: () => void };

// One audio element for the whole app, so two songs can never overlap. Reusing it
// also matters on iPhone, where each new element would need its own tap to unlock.
let audio: HTMLAudioElement | null = null;
let current: MusicHandle | null = null;

/** Start music on repeat, replacing whatever was playing. `onBlocked`: the browser wants a tap first. */
export function playMusic(music: PlayableMusic, onBlocked: () => void): MusicHandle {
  current?.stop();
  let wanted = true;
  let stopped = false;
  let backend: 'preview' | 'native' | null = null;

  const playAudio = () =>
    audio?.play().catch((error: Error) => {
      if (error.name === 'NotAllowedError' && !stopped) onBlocked();
      // anything else (offline, preview withdrawn): the clip carries on in silence
    });

  const startPreview = () => {
    backend = 'preview';
    const player = (audio ??= new Audio());
    const endSec = music.kind === 'song' ? music.durationSec : Infinity;
    player.src = music.kind === 'song' ? music.previewUrl : LOOPS[music.id].src;
    player.ontimeupdate = () => {
      if (player.currentTime >= endSec) player.currentTime = 0;
    };
    player.onended = () => {
      player.currentTime = 0;
      void playAudio();
    };
    if (wanted) void playAudio();
  };

  const startNative = async (plugin: TopoutMusicPlugin, song: Extract<Music, { kind: 'song' }>) => {
    const full = await canPlayFullSongs();
    if (stopped) return;
    if (!full) return startPreview();
    backend = 'native';
    try {
      await plugin.play({ songId: song.songId, startTimeSec: song.startTimeSec, durationSec: song.durationSec });
      // things may have changed while the song was loading
      if (stopped) await plugin.stop();
      else if (!wanted) await plugin.pause();
    } catch {
      if (!stopped) startPreview();
    }
  };

  const handle: MusicHandle = {
    pause: () => {
      wanted = false;
      if (stopped) return;
      if (backend === 'native') native()?.pause().catch(() => {});
      else if (backend === 'preview') audio?.pause();
    },
    resume: () => {
      wanted = true;
      if (stopped) return;
      if (backend === 'native') native()?.resume().catch(() => {});
      else if (backend === 'preview') void playAudio();
    },
    stop: () => {
      if (stopped) return;
      stopped = true;
      if (current === handle) current = null;
      if (backend === 'native') native()?.stop().catch(() => {});
      else if (backend === 'preview') audio?.pause();
    },
  };
  current = handle;

  const plugin = native();
  // without a plugin this must run right away: browsers only trust play() during a tap
  if (plugin && music.kind === 'song') void startNative(plugin, music);
  else startPreview();
  return handle;
}
