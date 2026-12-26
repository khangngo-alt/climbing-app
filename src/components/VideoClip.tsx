// A clip in a list. Only the clip you tapped gets a real video player, which
// keeps scrolling smooth and means two clips never play over each other.
import type { ReactNode } from 'react';

import { useVideoSource } from '../hooks/useVideoSource';
import { isPlayable } from '../lib/musicService';
import type { Music, VideoRef } from '../types';
import { ClipPlayer } from './ClipPlayer';
import { ClipThumb } from './ClipThumb';
import { ClipTicker } from './ClipTicker';
import { Icon } from './Icon';

export function VideoClip({
  video,
  music,
  active,
  onActivate,
  height = 360,
  quiet,
  watchId,
  gym,
  children,
}: {
  video: VideoRef;
  music: Music;
  active: boolean;
  onActivate: () => void;
  /** pixels, or any CSS length */
  height?: number | string;
  /** start without the clip's own sound */
  quiet?: boolean;
  /** lets useActivePost find this clip and see how much of it is on screen */
  watchId?: string;
  /** for posts: shown along the top, with the music */
  gym?: string;
  /** drawn over the clip */
  children?: ReactNode;
}) {
  const src = useVideoSource(video);
  return (
    <div data-clip={watchId} className="relative shrink-0 overflow-hidden rounded-xl bg-black" style={{ height }}>
      {src === null ? (
        <p className="flex size-full items-center justify-center text-muted">{video.kind === 'cloud' ? 'This clip couldn’t be loaded.' : 'This clip is no longer on this device.'}</p>
      ) : active && src !== undefined ? (
        <ClipPlayer src={src} trim={video.trim} music={music} quiet={quiet} gym={gym} />
      ) : (
        <button type="button" aria-label="Play clip" onClick={onActivate} className="relative block size-full">
          <ClipThumb video={video} src={src} />
          <span className="absolute inset-0 flex items-center justify-center">
            <span className="flex size-16 items-center justify-center rounded-full bg-black/60 pl-1 text-white">
              <Icon name="play" size={28} filled />
            </span>
          </span>
          {gym && <ClipTicker gym={gym} music={isPlayable(music) ? music : null} playing={false} />}
        </button>
      )}
      {children}
    </div>
  );
}
