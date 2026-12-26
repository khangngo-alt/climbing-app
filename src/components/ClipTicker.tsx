import { LOOPS } from '../data/media';
import type { PlayableMusic } from '../lib/musicService';
import { BeatIcon } from './BeatIcon';

/** Along the top of a clip in a post: where it was climbed and what's playing. */
export function ClipTicker({
  gym,
  music,
  playing,
  onUnblock,
}: {
  /** '' when nobody said */
  gym: string;
  music: PlayableMusic | null;
  playing: boolean;
  /** the browser wants a tap before it plays sound */
  onUnblock?: () => void;
}) {
  const song = music && (music.kind === 'song' ? `${music.title} – ${music.artist}` : `${LOOPS[music.id].title} – Topout`);
  const text = [gym, song].filter(Boolean).join(' · ');
  if (!text) return null;
  const pill = 'flex h-8 min-w-0 items-center overflow-hidden rounded-full border border-white/15 bg-black/70 text-[13px] font-semibold text-white backdrop-blur-md';

  if (onUnblock) {
    return (
      <button type="button" onClick={onUnblock} className="absolute top-1.5 left-3 mt-(--clip-inset,0px) z-10 flex min-h-11 items-center gap-2">
        <span className={`${pill} px-3`}>Tap for sound</span>
        <BeatIcon playing={false} />
      </button>
    );
  }
  return (
    // the right side is left free for the mute button
    <span className={`pointer-events-none absolute top-3 left-3 mt-(--clip-inset,0px) z-10 flex gap-2 ${music ? 'right-3' : 'right-14'}`}>
      <span className={`${pill} ${music ? 'flex-1' : ''}`}>
        {music && playing ? (
          <>
            <span className="sr-only">{text}</span>
            {/* two identical halves, so the scroll can repeat without a jump */}
            <span aria-hidden="true" className="min-w-0 flex-1 overflow-hidden mask-x-from-[calc(100%-22px)] mask-x-to-100%">
              <span className="flex w-max animate-ticker motion-reduce:animate-none">
                {[0, 1, 2, 3].map((i) => (
                  <span key={i} className="shrink-0 px-3.5 whitespace-nowrap">
                    {text}
                  </span>
                ))}
              </span>
            </span>
          </>
        ) : (
          <span className="truncate px-3.5">{text}</span>
        )}
      </span>
      {music && <BeatIcon playing={playing} />}
    </span>
  );
}
