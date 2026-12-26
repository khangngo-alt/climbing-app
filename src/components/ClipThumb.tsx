import { useState } from 'react';

import { DEMO_CLIPS } from '../data/media';
import { useVideoSource } from '../hooks/useVideoSource';
import type { VideoRef } from '../types';
import { Skeleton } from './Skeleton';

/** Does this clip have a ready-made picture, so showing it takes no video player? */
export const hasPicture = (video: VideoRef) => (video.kind === 'demo' ? video.coverSec === undefined : video.kind === 'cloud' && video.poster !== undefined);

/** A still picture of a clip, filling its box. It shimmers until it arrives. `src` comes from useVideoSource.
 * `whole`: show all of it, with bars if needed; 'wide' does that only for clips filmed sideways. */
export function ClipThumb({ video, src, whole = false }: { video: VideoRef; src: string | null | undefined; whole?: boolean | 'wide' }) {
  // uploaded clips have a picture of their own, so a feed doesn't load every video
  const picture = video.kind === 'cloud' ? video.poster : undefined;
  const poster = useVideoSource(picture ? { kind: 'cloud', path: picture } : undefined);
  const [wide, setWide] = useState(false);
  const [arrived, setArrived] = useState<string | null>(null);

  const still = video.kind === 'demo' && video.coverSec === undefined ? DEMO_CLIPS[video.id].poster : picture && poster !== null ? poster : null;
  // otherwise a frame from the video: the chosen cover, or just after the start
  const at = video.coverSec ?? (video.trim?.startSec ?? 0) + 0.1;
  const frame = still === null && src ? `${src}#t=${at}` : null;
  const waiting = still === undefined || (still === null && src === undefined);
  const showing = still ?? frame;
  if (!waiting && !showing) return null; // gone

  const look = `absolute inset-0 size-full ${whole === true || (whole && wide) ? 'object-contain' : 'object-cover'}`;
  const done = () => setArrived(showing);
  return (
    <>
      {(waiting || arrived !== showing) && <Skeleton className="absolute inset-0" />}
      {still && <img key={still} src={still} alt="" onLoad={(e) => (setWide(e.currentTarget.naturalWidth > e.currentTarget.naturalHeight), done())} onError={done} className={`${look} ${arrived === still ? 'animate-appear motion-reduce:animate-none' : 'opacity-0'}`} />}
      {/* never hidden while it loads: iPhones can draw the frame without saying so */}
      {frame && <video key={frame} src={frame} muted playsInline preload="metadata" onLoadedMetadata={(e) => (setWide(e.currentTarget.videoWidth > e.currentTarget.videoHeight), done())} onError={done} className={look} />}
    </>
  );
}
