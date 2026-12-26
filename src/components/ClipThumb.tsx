import { DEMO_CLIPS } from '../data/media';
import { useVideoSource } from '../hooks/useVideoSource';
import type { VideoRef } from '../types';

/** A still picture of a clip, filling its box. `src` comes from useVideoSource. */
export function ClipThumb({ video, src, whole = false }: { video: VideoRef; src: string | null | undefined; whole?: boolean }) {
  const look = `absolute inset-0 size-full ${whole ? 'object-contain' : 'object-cover'}`;
  // uploaded clips have a picture of their own, so a feed doesn't load every video
  const picture = video.kind === 'cloud' ? video.poster : undefined;
  const poster = useVideoSource(picture ? { kind: 'cloud', path: picture } : undefined);
  if (video.kind === 'demo' && video.coverSec === undefined) return <img src={DEMO_CLIPS[video.id].poster} alt="" className={look} />;
  if (picture && poster !== null) return poster ? <img src={poster} alt="" className={look} /> : null;
  // show a frame from the video: the chosen cover, or just after the start
  const at = video.coverSec ?? (video.trim?.startSec ?? 0) + 0.1;
  return src ? <video key={at} src={`${src}#t=${at}`} muted playsInline preload="metadata" className={look} /> : null;
}
