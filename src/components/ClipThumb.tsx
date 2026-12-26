import { DEMO_CLIPS } from '../data/media';
import type { VideoRef } from '../types';

/** A still picture of a clip, filling its box. `src` comes from useVideoSource. */
export function ClipThumb({ video, src, whole = false }: { video: VideoRef; src: string | null | undefined; whole?: boolean }) {
  const look = `absolute inset-0 size-full ${whole ? 'object-contain' : 'object-cover'}`;
  if (video.kind === 'demo' && video.coverSec === undefined) return <img src={DEMO_CLIPS[video.id].poster} alt="" className={look} />;
  // show a frame from the video: the chosen cover, or just after the start
  const at = video.coverSec ?? (video.trim?.startSec ?? 0) + 0.1;
  return src ? <video key={at} src={`${src}#t=${at}`} muted playsInline preload="metadata" className={look} /> : null;
}
