// The only file that knows where songs come from and what plays them.
//
// In a browser: Apple's iTunes Search API finds songs, and we stream its 30-second
// preview. We don't know which part of the song Apple chose for the preview, so a part
// picked from it is stored as previewStartSec, and everyone hears it from the preview.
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
import { bandLevels, mixArtists, parseChart, parseSongs, soundBars } from './logic';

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
    songs = parseSongs(await askApple(`search?${query}`, signal));
  }
  found.set(term, songs);
  return songs;
}

async function askApple(path: string, signal?: AbortSignal): Promise<unknown> {
  const response = await fetch(`https://itunes.apple.com/${path}`, { signal });
  if (!response.ok) throw new Error(`Apple Music request failed (${response.status})`);
  return response.json();
}

// hip-hop, indie and electronic, for a list that's full before anyone types
const ARTISTS = {
  'Kendrick Lamar': 368183298,
  'Tame Impala': 290242959,
  ODESZA: 739033803,
  'Travis Scott': 549236696,
  'The Strokes': 560289,
  'Fred again..': 1455262408,
  'Run The Jewels': 732932144,
  Justice: 145072812,
};

export type SongList = 'recommended' | 'trending';
const lists = new Map<SongList, Promise<Song[]>>();

async function recommended(): Promise<Song[]> {
  try {
    // one request for everyone, because Apple limits how often you can ask
    const songs = mixArtists(await askApple(`lookup?id=${Object.values(ARTISTS).join()}&entity=song&limit=10`));
    if (songs.length > 0) return songs;
  } catch {
    // try plain searches instead
  }
  const { signal } = new AbortController();
  const found = await Promise.all(Object.keys(ARTISTS).slice(0, 4).map((name) => searchSongs(name, signal)));
  return found.flatMap((songs) => songs.slice(0, 6));
}

/** Apple's live top-songs chart. The chart lacks song lengths, so look the songs up as well. */
async function trending(): Promise<Song[]> {
  const ids = parseChart(await askApple('us/rss/topsongs/limit=100/json')).slice(0, 30);
  if (ids.length === 0) return [];
  const songs = new Map(parseSongs(await askApple(`lookup?id=${ids.join()}&entity=song`)).map((s) => [s.songId, s]));
  return ids.flatMap((id) => songs.get(id) ?? []);
}

/** A ready-made list, fetched once per visit. */
export function songList(list: SongList): Promise<Song[]> {
  let songs = lists.get(list);
  if (!songs) {
    songs = list === 'trending' ? trending() : recommended();
    lists.set(list, songs);
    songs.catch(() => lists.delete(list)); // so trying again asks again
  }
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

export const WAVE_BARS = 72;
const waves = new Map<string, Promise<number[]>>();

/** How loud a preview is from start to end, as bars. Rejects if it can't be downloaded or read. */
export function waveform(previewUrl: string): Promise<number[]> {
  let bars = waves.get(previewUrl);
  if (!bars) {
    bars = (async () => {
      const response = await fetch(previewUrl);
      if (!response.ok) throw new Error(`Preview request failed (${response.status})`);
      // an offline context can decode without a tap, and a low rate is plenty for bars
      const sound = await new OfflineAudioContext(1, 1, 8000).decodeAudioData(await response.arrayBuffer());
      return soundBars(sound.getChannelData(0), WAVE_BARS);
    })();
    waves.set(previewUrl, bars);
    bars.catch(() => waves.delete(previewUrl)); // so opening the song again tries again
  }
  return bars;
}

// ------------------------------------------------------------------ playing

export type MusicHandle = {
  pause: () => void;
  resume: () => void;
  stop: () => void;
  /** Play another part of the same preview, without loading it again. */
  move: (startSec: number, durationSec: number) => void;
  /** Seconds into the preview, or null if we can't tell (not loaded yet, or a full song). */
  position: () => number | null;
  /** Jump to this many seconds into the preview. */
  seek: (sec: number) => void;
};

// One audio element for the whole app, so two songs can never overlap. Reusing it
// also matters on iPhone, where each new element would need its own tap to unlock.
let audio: HTMLAudioElement | null = null;
let current: MusicHandle | null = null;

// The beat icon needs to hear the song, which means routing the audio element through
// Web Audio. Two traps: it can't be undone, and a suspended context makes the song
// silent. So only do it once the context is running, and only for audio we may read
// (crossOrigin). If a song can't be loaded that way, a second, plain element plays it.
let plainAudio: HTMLAudioElement | null = null;
let context: AudioContext | null = null;
let analyser: AnalyserNode | null = null;
let bins = new Uint8Array(0);

function analyse(player: HTMLAudioElement) {
  // before the first tap a context can't start, and trying logs a warning
  if (analyser || !navigator.userActivation?.hasBeenActive) return;
  try {
    if (!context) {
      context = new AudioContext();
      void context.resume().catch(() => {});
    }
    if (context.state !== 'running') return; // asked again on the next frame
    const node = context.createAnalyser();
    node.fftSize = 512;
    node.smoothingTimeConstant = 0.6;
    node.connect(context.destination);
    context.createMediaElementSource(player).connect(node);
    bins = new Uint8Array(node.frequencyBinCount);
    analyser = node;
  } catch {
    // no Web Audio here: the icon pulses by itself
  }
}

/** How loud the playing song is right now, lows to highs, each 0 to 1. `null` = can't tell. */
export function musicLevels(): number[] | null {
  if (!audio || audio.paused || !audio.crossOrigin) return null;
  analyse(audio);
  if (!analyser || context?.state !== 'running') return null;
  analyser.getByteFrequencyData(bins);
  return bandLevels(bins);
}

/** Start music on repeat, replacing whatever was playing. `onBlocked`: the browser wants a tap first. */
export function playMusic(music: PlayableMusic, onBlocked: () => void): MusicHandle {
  current?.stop();
  let wanted = true;
  let stopped = false;
  let backend: 'preview' | 'native' | null = null;

  let player: HTMLAudioElement | null = null;
  // the part of the preview that repeats
  let startSec = (music.kind === 'song' && music.previewStartSec) || 0;
  let endSec = music.kind === 'song' ? startSec + music.durationSec : Infinity;

  const playAudio = () => {
    // iPhones suspend the context during calls and in the background
    if (analyser && player === audio && context && context.state !== 'running') {
      void context.resume().catch(() => {});
      setTimeout(() => {
        if (wanted && !stopped && context?.state !== 'running') onBlocked();
      }, 400);
    }
    player?.play().catch((error: Error) => {
      if (stopped) return;
      if (error.name === 'NotAllowedError') onBlocked();
      else if (error.name === 'NotSupportedError' && player === audio) {
        player?.pause(); // a failed element still counts as playing, which would freeze the beat icon
        startPreview((plainAudio ??= new Audio()));
      }
      // anything else (offline, preview withdrawn): the clip carries on in silence
    });
  };

  const sharedAudio = () => {
    if (!audio) {
      audio = new Audio();
      audio.crossOrigin = 'anonymous';
    }
    return audio;
  };

  const startPreview = (on: HTMLAudioElement) => {
    backend = 'preview';
    player = on;
    on.src = music.kind === 'song' ? music.previewUrl : LOOPS[music.id].src;
    on.onloadedmetadata = () => {
      if (startSec > on.duration - 1) startSec = 0; // a preview shorter than expected
      if (startSec > 0) on.currentTime = startSec;
    };
    on.ontimeupdate = () => {
      if (on.currentTime >= endSec) on.currentTime = startSec;
    };
    on.onended = () => {
      on.currentTime = startSec;
      playAudio();
    };
    if (wanted) playAudio();
  };

  const startNative = async (plugin: TopoutMusicPlugin, song: Extract<Music, { kind: 'song' }>) => {
    const full = await canPlayFullSongs();
    if (stopped) return;
    if (!full) return startPreview(sharedAudio());
    backend = 'native';
    try {
      await plugin.play({ songId: song.songId, startTimeSec: song.startTimeSec, durationSec: song.durationSec });
      // things may have changed while the song was loading
      if (stopped) await plugin.stop();
      else if (!wanted) await plugin.pause();
    } catch {
      if (!stopped) startPreview(sharedAudio());
    }
  };

  const handle: MusicHandle = {
    pause: () => {
      wanted = false;
      if (stopped) return;
      if (backend === 'native') native()?.pause().catch(() => {});
      else player?.pause();
    },
    resume: () => {
      wanted = true;
      if (stopped) return;
      if (backend === 'native') native()?.resume().catch(() => {});
      else if (backend === 'preview') playAudio();
    },
    stop: () => {
      if (stopped) return;
      stopped = true;
      if (current === handle) current = null;
      if (backend === 'native') native()?.stop().catch(() => {});
      else player?.pause();
    },
    move: (start, duration) => {
      startSec = start;
      endSec = start + duration;
      // before that, loading it does the seeking
      if (!stopped && player && player.readyState > 0) player.currentTime = start;
    },
    position: () => (!stopped && player && player.readyState > 0 ? player.currentTime : null),
    seek: (sec) => {
      if (!stopped && player && player.readyState > 0) player.currentTime = sec;
    },
  };
  current = handle;

  const plugin = native();
  // without a plugin this must run right away: browsers only trust play() during a tap
  if (plugin && music.kind === 'song' && music.previewStartSec === undefined) void startNative(plugin, music);
  else startPreview(sharedAudio());
  return handle;
}
