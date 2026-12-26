// A clip in a list. Only the clip you tapped gets a real video player, which
// keeps scrolling smooth and means two clips never play over each other.
import { useRef, useState, type ReactNode } from 'react';

import { useVideoSource } from '../hooks/useVideoSource';
import { isPlayable } from '../lib/musicService';
import type { Music, VideoRef } from '../types';
import { ClipPlayer } from './ClipPlayer';
import { ClipThumb, hasPicture } from './ClipThumb';
import { ClipTicker } from './ClipTicker';
import { HeartBurst } from './HeartBurst';
import { Icon } from './Icon';

export function VideoClip({
  video,
  music,
  active,
  onActivate,
  height = 360,
  fill = false,
  quiet,
  watchId,
  gym,
  like,
  children,
}: {
  video: VideoRef;
  music: Music;
  active: boolean;
  onActivate: () => void;
  /** pixels, or any CSS length */
  height?: number | string;
  /** take up the whole box around it, showing the whole picture */
  fill?: boolean;
  /** start without the clip's own sound */
  quiet?: boolean;
  /** lets useActivePost find this clip and see how much of it is on screen */
  watchId?: string;
  /** for posts: shown along the top, with the music. '' if there's no gym */
  gym?: string;
  /** makes a double tap like it, or take the like back */
  like?: { liked: boolean; toggle: () => void };
  /** drawn over the clip */
  children?: ReactNode;
}) {
  const src = useVideoSource(video);
  const lastTap = useRef(0);
  const [burst, setBurst] = useState<{ key: number; liked: boolean } | null>(null);
  const playing = active && src !== undefined;
  const double = like && {
    last: lastTap,
    onDoubleTap: () => {
      setBurst({ key: Date.now(), liked: !like.liked });
      like.toggle();
    },
  };
  return (
    <div data-clip={watchId} className={`relative shrink-0 overflow-hidden bg-black ${fill ? 'size-full' : 'rounded-xl'}`} style={fill ? undefined : { height }}>
      {src === null ? (
        <p className="flex size-full items-center justify-center text-muted">{video.kind === 'cloud' ? 'This clip couldn’t be loaded.' : 'This clip is no longer on this device.'}</p>
      ) : (
        <>
          {/* stays behind the player until its first frame, unless that would take a second player */}
          {(!playing || hasPicture(video)) && <ClipThumb video={video} src={src} whole={fill} />}
          {playing ? (
            <ClipPlayer src={src} trim={video.trim} music={music} quiet={quiet} gym={gym} whole={fill} double={double} />
          ) : (
            <button
              type="button"
              aria-label="Play clip"
              onClick={(event) => {
                lastTap.current = event.detail > 0 ? event.timeStamp : 0;
                onActivate();
              }}
              className="relative block size-full"
            >
              <span className="absolute inset-0 flex items-center justify-center">
                <span className="flex size-16 items-center justify-center rounded-full bg-black/60 pl-1 text-white">
                  <Icon name="play" size={28} filled />
                </span>
              </span>
              {gym !== undefined && <ClipTicker gym={gym} music={isPlayable(music) ? music : null} playing={false} />}
            </button>
          )}
        </>
      )}
      {children}
      {burst && <HeartBurst key={burst.key} liked={burst.liked} onDone={() => setBurst(null)} />}
    </div>
  );
}
