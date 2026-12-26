import { DEMO_CLIPS } from '../data/media';
import type { VideoRef } from '../types';

/** A still picture of a clip, filling its box. `src` comes from useVideoSource. */
export function ClipThumb({ video, src }: { video: VideoRef; src: string | null | undefined }) {
  const look = 'absolute inset-0 size-full object-cover';
  if (video.kind === 'demo') return <img src={DEMO_CLIPS[video.id].poster} alt="" className={look} />;
  // your own clips: show a frame from the video
  return src ? (
    <video src={`${src}#t=${(video.trim?.startSec ?? 0) + 0.1}`} muted playsInline preload="metadata" className={look} />
  ) : null;
}
