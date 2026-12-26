import { useEffect, useEffectEvent, useRef, useState, type MouseEvent, type RefObject } from 'react';

import { isPlayable, playMusic, type MusicHandle } from '../lib/musicService';
import type { Music, Trim } from '../types';
import { Icon } from './Icon';
import { ClipTicker } from './ClipTicker';
import { MusicBadge } from './MusicBadge';

/** Two taps closer together than this are a double tap. */
const DOUBLE_TAP_MS = 280;

export type DoubleTap = {
  /** when the clip was last tapped, kept by the parent so the tap that starts it counts too */
  last: RefObject<number>;
  onDoubleTap: () => void;
};

/**
 * Plays one clip on repeat, with optional music. Tap to pause; with `double`, pausing waits
 * a moment to see whether a second tap follows. Music always replaces
 * the clip's own sound. `quiet`: start without the clip's sound, and offer a button for it.
 */
export function ClipPlayer({
  src,
  trim,
  music,
  quiet = false,
  whole = false,
  gym,
  double,
}: {
  src: string;
  trim?: Trim;
  music: Music;
  quiet?: boolean;
  /** show the whole picture, with bars if needed, instead of filling the box */
  whole?: boolean;
  /** in a post: name the gym ('' for none) and music along the top, instead of a music badge */
  gym?: string;
  double?: DoubleTap;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const sound = useRef<MusicHandle | null>(null);
  const [paused, setPaused] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [soundOn, setSoundOn] = useState(!quiet);
  const playable = isPlayable(music) ? music : null;
  const musicKey = JSON.stringify(playable);
  const startSec = trim?.startSec ?? 0;
  const endSec = trim?.endSec ?? Infinity;

  const playVideo = () => {
    // if the device refuses to autoplay, show the play button instead
    video.current?.play().catch((error: Error) => {
      if (error.name !== 'NotAllowedError') return;
      setPaused(true);
      sound.current?.pause();
    });
  };

  const pauseBoth = () => {
    video.current?.pause();
    sound.current?.pause();
  };

  const resumeBoth = () => {
    playVideo();
    sound.current?.resume();
  };

  const pausing = useRef<number | undefined>(undefined); // a pause waiting to see if another tap follows
  useEffect(() => () => clearTimeout(pausing.current), []);

  const tap = (event: MouseEvent) => {
    // a key press or a screen reader (no click count) isn't half of a double tap
    const tapped = double && event.detail > 0 ? double : null;
    if (tapped && event.timeStamp - tapped.last.current < DOUBLE_TAP_MS) {
      clearTimeout(pausing.current);
      tapped.last.current = 0;
      tapped.onDoubleTap();
      return;
    }
    if (tapped) tapped.last.current = event.timeStamp;
    if (paused) {
      resumeBoth();
      setPaused(false);
      return;
    }
    const pause = () => {
      pauseBoth();
      setPaused(true);
    };
    if (tapped) pausing.current = window.setTimeout(pause, DOUBLE_TAP_MS);
    else pause();
  };

  useEffect(() => {
    const player = video.current;
    playVideo();
    return () => player?.pause();
  }, [src]);

  const startMusic = useEffectEvent(() => {
    setBlocked(false);
    if (!playable) return;
    sound.current = playMusic(playable, () => setBlocked(true));
    if (paused) sound.current.pause();
  });

  useEffect(() => {
    startMusic();
    return () => {
      sound.current?.stop();
      sound.current = null;
    };
  }, [musicKey]);

  const toStart = () => {
    if (video.current) video.current.currentTime = startSec;
  };
  const trimMoved = useEffectEvent(() => {
    if (video.current && video.current.readyState > 0) toStart();
  });
  useEffect(() => trimMoved(), [startSec, endSec]);

  // silence in the background; carry on afterwards unless it was paused by hand
  const visibilityChanged = useEffectEvent(() => {
    if (document.visibilityState === 'hidden') pauseBoth();
    else if (!paused) resumeBoth();
  });
  useEffect(() => {
    const onChange = () => visibilityChanged();
    document.addEventListener('visibilitychange', onChange);
    return () => document.removeEventListener('visibilitychange', onChange);
  }, []);

  const unblock =
    blocked && !paused
      ? () => {
          setBlocked(false);
          sound.current?.resume();
        }
      : undefined;

  return (
    <div className="relative size-full">
      <button type="button" aria-label={paused ? 'Play' : 'Pause'} onClick={tap} className="relative block size-full">
        <video
          ref={video}
          src={src}
          muted={playable !== null || !soundOn}
          playsInline
          preload="auto"
          onLoadedMetadata={() => trim && toStart()}
          onTimeUpdate={(e) => e.currentTarget.currentTime >= endSec && toStart()}
          onEnded={() => {
            toStart();
            playVideo();
          }}
          className={`size-full ${whole ? 'object-contain' : 'object-cover'}`}
        />
        {paused && (
          <span className="absolute inset-0 flex items-center justify-center text-white">
            <Icon name="play" size={44} filled />
          </span>
        )}
      </button>
      {gym !== undefined ? (
        <ClipTicker gym={gym} music={playable} playing={!paused && !blocked} onUnblock={unblock} />
      ) : (
        playable && <MusicBadge music={playable} playing={!paused && !blocked} onUnblock={unblock} />
      )}
      {!playable && quiet && (
        <button
          type="button"
          aria-label={soundOn ? 'Mute clip' : 'Unmute clip'}
          onClick={() => setSoundOn(!soundOn)}
          className="absolute top-1.5 right-1.5 z-10 flex size-11 items-center justify-center text-white"
        >
          <span className="flex size-8 items-center justify-center rounded-full bg-black/65">
            <Icon name={soundOn ? 'soundOn' : 'soundOff'} size={16} />
          </span>
        </button>
      )}
    </div>
  );
}
