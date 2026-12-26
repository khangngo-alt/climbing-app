import { useEffect, useRef, useState } from 'react';

import { LOOPS } from '../data/media';
import type { Music } from '../types';
import { Icon } from './Icon';

/** Plays one clip on repeat, with optional music. Tap to pause. */
export function ClipPlayer({ src, music }: { src: string; music: Music }) {
  const loop = music.kind === 'loop' ? LOOPS[music.id].src : null;
  const video = useRef<HTMLVideoElement>(null);
  const audio = useRef<HTMLAudioElement>(null);
  const [paused, setPaused] = useState(false);

  const start = () => {
    // if the device refuses to autoplay, show the play button instead
    const refused = (error: Error) => error.name === 'NotAllowedError' && setPaused(true);
    video.current?.play().catch(refused);
    audio.current?.play().catch(refused);
  };

  const toggle = () => {
    if (paused) {
      start();
    } else {
      video.current?.pause();
      audio.current?.pause();
    }
    setPaused(!paused);
  };

  useEffect(() => {
    const players = [video.current, audio.current];
    start();
    // a removed <audio> element can keep playing, so stop both explicitly
    return () => players.forEach((p) => p?.pause());
  }, [src, loop]);

  return (
    <button type="button" aria-label={paused ? 'Play' : 'Pause'} onClick={toggle} className="relative block size-full">
      {/* the music replaces the gym noise */}
      <video ref={video} src={src} muted={loop !== null} loop playsInline preload="auto" className="size-full object-cover" />
      {loop && <audio ref={audio} src={loop} loop preload="auto" />}
      {paused && (
        <span className="absolute inset-0 flex items-center justify-center text-white">
          <Icon name="play" size={44} filled />
        </span>
      )}
    </button>
  );
}
