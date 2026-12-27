import { useEffect, useEffectEvent, useRef, useState, type MouseEvent, type RefObject } from 'react';

import { isPlayable, playMusic, type MusicHandle } from '../lib/musicService';
import type { Music, Trim } from '../types';
import { ClipBlur, drawBlur } from './ClipBlur';
import { Icon } from './Icon';
import { MusicBadge } from './MusicBadge';
import { MusicLine } from './MusicLine';

/** Turning a post's music off lasts until you turn it back on or reopen the app, not just for that post. */
let musicOff = false;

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
  musicAt,
  double,
}: {
  src: string;
  trim?: Trim;
  music: Music;
  quiet?: boolean;
  /** never crop, not even clips filmed upright */
  whole?: boolean;
  /** where to name the music on one line (position classes), instead of the badge at the bottom */
  musicAt?: string;
  double?: DoubleTap;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const blur = useRef<HTMLCanvasElement>(null);
  const sound = useRef<MusicHandle | null>(null);
  const [wide, setWide] = useState(false); // filmed sideways: filling a tall box would cut most of it off
  const uncropped = whole || wide;
  const [paused, setPaused] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [soundOn, setSoundOn] = useState(!quiet);
  const [musicOn, setMusicOn] = useState(!quiet || !musicOff);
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
    if (musicOn) sound.current?.resume();
  };

  const toggleSound = () => {
    if (!playable) return setSoundOn(!soundOn);
    musicOff = musicOn;
    setMusicOn(!musicOn);
    if (musicOn) sound.current?.pause();
    else if (!paused) sound.current?.resume();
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
    if (paused || !musicOn) sound.current.pause();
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
    blocked && !paused && musicOn
      ? () => {
          setBlocked(false);
          sound.current?.resume();
        }
      : undefined;

  return (
    <div className="relative size-full overflow-hidden">
      {uncropped && <ClipBlur ref={blur} />}
      <button type="button" aria-label={paused ? 'Play' : 'Pause'} onClick={tap} className="relative block size-full">
        <video
          ref={video}
          src={src}
          muted={playable !== null || !soundOn}
          playsInline
          preload="auto"
          onLoadedMetadata={(e) => {
            setWide(e.currentTarget.videoWidth > e.currentTarget.videoHeight);
            if (trim) toStart();
          }}
          onTimeUpdate={(e) => {
            drawBlur(blur.current, e.currentTarget);
            if (e.currentTarget.currentTime >= endSec) toStart();
          }}
          onEnded={() => {
            toStart();
            playVideo();
          }}
          className={`size-full ${uncropped ? 'object-contain' : 'object-cover'}`}
        />
        {paused && (
          <span className="absolute inset-0 flex items-center justify-center text-white">
            <Icon name="play" size={44} filled />
          </span>
        )}
      </button>
      {playable &&
        (musicAt ? (
          <MusicLine music={playable} playing={!paused && !blocked && musicOn} onUnblock={unblock} className={`absolute z-20 ${musicAt}`} />
        ) : (
          <MusicBadge music={playable} playing={!paused && !blocked} onUnblock={unblock} />
        ))}
      {quiet && (
        <button
          type="button"
          aria-label={playable ? (musicOn ? 'Mute music' : 'Unmute music') : soundOn ? 'Mute clip' : 'Unmute clip'}
          onClick={toggleSound}
          className="absolute right-1.5 bottom-1.5 z-20 flex size-11 items-center justify-center text-white press"
        >
          <Icon name={(playable ? musicOn : soundOn) ? 'soundOn' : 'soundOff'} size={20} />
        </button>
      )}
    </div>
  );
}
