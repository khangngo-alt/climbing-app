import { LOOPS } from '../data/media';
import type { Music } from '../types';
import { BeatIcon } from './BeatIcon';
import { Icon } from './Icon';

/** A post's song on one line, "Artist · Title", with bars that move while it plays. */
export function MusicLine({
  music,
  playing,
  onUnblock,
  className = '',
}: {
  music: Exclude<Music, { kind: 'none' }>;
  /** leave out where there's no clip to play it with */
  playing?: boolean;
  /** the browser wants a tap before it plays sound */
  onUnblock?: () => void;
  className?: string;
}) {
  const text = music.kind === 'tag' ? music.title : music.kind === 'loop' ? `Topout · ${LOOPS[music.id].title}` : `${music.artist} · ${music.title}`;
  const look = `flex h-5 min-w-0 items-center gap-2 text-[14px] leading-5 text-white/80 ${className}`;
  const inside = (
    <>
      <Icon name="music" size={14} className="text-white" />
      <span className="truncate">{onUnblock ? 'Tap for sound' : text}</span>
      {playing !== undefined && <BeatIcon playing={playing} />}
    </>
  );
  return onUnblock ? (
    // the box around it makes the line easy to hit
    <button type="button" onClick={onUnblock} className={`${look} before:absolute before:-inset-x-2 before:-inset-y-3`}>
      {inside}
    </button>
  ) : (
    <p className={`pointer-events-none ${look}`}>{inside}</p>
  );
}
