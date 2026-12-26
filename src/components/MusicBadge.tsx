import { LOOPS } from '../data/media';
import type { PlayableMusic } from '../lib/musicService';
import { Icon } from './Icon';

/** The pill on a clip that names its music. Artwork turns while it plays. */
export function MusicBadge({ music, playing, onUnblock }: { music: PlayableMusic; playing: boolean; onUnblock?: () => void }) {
  const name = music.kind === 'song' ? `${music.title} · ${music.artist}` : `${LOOPS[music.id].title} · Topout`;
  const spin = playing ? 'animate-spin [animation-duration:6s] motion-reduce:animate-none' : '';
  const inside = (
    <>
      {music.kind === 'song' && music.artworkUrl ? (
        <img src={music.artworkUrl} alt="" className={`size-7 rounded-full object-cover ${spin}`} />
      ) : (
        <span className={`flex size-7 items-center justify-center rounded-full bg-accent text-on-accent ${spin}`}>
          <Icon name="music" size={14} />
        </span>
      )}
      {onUnblock ? (
        <span className="text-[13px] font-semibold">Tap for sound</span>
      ) : (
        <span className="max-w-36 overflow-hidden text-[13px] whitespace-nowrap">
          {/* written twice so the scroll can loop without a gap */}
          <span className={`inline-block ${playing ? 'animate-marquee motion-reduce:animate-none' : ''}`}>
            <span className="pr-6">{name}</span>
            {playing && (
              <span aria-hidden="true" className="pr-6">
                {name}
              </span>
            )}
          </span>
        </span>
      )}
    </>
  );
  const look = 'absolute bottom-3 left-3 z-10 flex min-h-9 items-center gap-2 rounded-full bg-black/65 py-1 pr-3 pl-1 text-white';
  return onUnblock ? (
    <button type="button" onClick={onUnblock} className={look}>
      {inside}
    </button>
  ) : (
    <div className={`${look} pointer-events-none`}>{inside}</div>
  );
}
