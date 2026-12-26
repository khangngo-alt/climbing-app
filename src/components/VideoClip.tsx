// A clip in a list. Only the clip you tapped gets a real video player, which
// keeps scrolling smooth and means two clips never play over each other.
import { DEMO_CLIPS } from '../data/media';
import { useVideoSource } from '../hooks/useVideoSource';
import { isPlayable } from '../lib/musicService';
import type { Music, VideoRef } from '../types';
import { ClipPlayer } from './ClipPlayer';
import { Icon } from './Icon';
import { MusicBadge } from './MusicBadge';

export function VideoClip({
  video,
  music,
  active,
  onActivate,
  height = 360,
  quiet,
  watchId,
}: {
  video: VideoRef;
  music: Music;
  active: boolean;
  onActivate: () => void;
  height?: number;
  /** start without the clip's own sound */
  quiet?: boolean;
  /** lets useActivePost find this clip and see how much of it is on screen */
  watchId?: string;
}) {
  const src = useVideoSource(video);
  return (
    <div data-clip={watchId} className="relative shrink-0 overflow-hidden rounded-xl bg-black" style={{ height }}>
      {src === null ? (
        <p className="flex size-full items-center justify-center text-muted">This clip is no longer on this device.</p>
      ) : active && src !== undefined ? (
        <ClipPlayer src={src} trim={video.trim} music={music} quiet={quiet} />
      ) : (
        <button type="button" aria-label="Play clip" onClick={onActivate} className="relative block size-full">
          {video.kind === 'demo' ? (
            <img src={DEMO_CLIPS[video.id].poster} alt="" className="absolute inset-0 size-full object-cover" />
          ) : (
            // your own clips: show a frame from the video as the thumbnail
            src && <video src={`${src}#t=${(video.trim?.startSec ?? 0) + 0.1}`} muted playsInline preload="metadata" className="absolute inset-0 size-full object-cover" />
          )}
          <span className="absolute inset-0 flex items-center justify-center">
            <span className="flex size-16 items-center justify-center rounded-full bg-black/60 pl-1 text-white">
              <Icon name="play" size={28} filled />
            </span>
          </span>
          {isPlayable(music) && <MusicBadge music={music} playing={false} />}
        </button>
      )}
    </div>
  );
}
