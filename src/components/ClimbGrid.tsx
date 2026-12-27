import { HOLD_COLORS } from '../data/holds';
import { OUTCOME_LOOK } from '../data/outcomes';
import { useVideoSource } from '../hooks/useVideoSource';
import type { MyClimb } from '../lib/grid';
import { climbName, gradeLabel, outcomeOf } from '../lib/logic';
import { useNav } from '../lib/nav';
import { ClipThumb } from './ClipThumb';
import { Icon } from './Icon';
import { Skeleton } from './Skeleton';

const GRID = 'grid grid-cols-3 gap-0.5';

/** Your climbs as three columns of thumbnails. Tap one to open it. */
export function ClimbGrid({ climbs }: { climbs: MyClimb[] }) {
  return (
    <ul aria-label="Your climbs" className={GRID}>
      {climbs.map((c) => (
        <li key={c.id}>
          <Tile item={c} />
        </li>
      ))}
    </ul>
  );
}

export function GridSkeleton() {
  return (
    <div className={GRID}>
      <p role="status" className="sr-only">
        Loading climbs…
      </p>
      {Array.from({ length: 9 }, (_, i) => (
        <Skeleton key={i} className="aspect-3/4" />
      ))}
    </div>
  );
}

function Tile({ item: { id, kind, climb } }: { item: MyClimb }) {
  const { open } = useNav();
  const src = useVideoSource(climb.video);
  const outcome = outcomeOf(climb);
  const pinned = 'pinnedAt' in climb && climb.pinnedAt !== undefined;
  return (
    <button
      type="button"
      aria-label={`Open ${kind === 'draft' ? 'draft ' : ''}${climbName(climb)}, ${outcome}${pinned ? ', pinned' : ''}`}
      onClick={() => open({ kind: 'climb', id })}
      className="relative block aspect-3/4 w-full overflow-hidden bg-card press"
    >
      {climb.video && src !== null ? <ClipThumb video={climb.video} src={src} /> : <NoClip grade={climb.grade} color={climb.color} />}
      <span className="absolute inset-x-0 bottom-0 flex bg-linear-to-t from-black/90 from-20% via-black/80 via-55% to-transparent px-2 pt-7 pb-1.5 text-[13px] whitespace-nowrap text-white stat">
        {gradeLabel(climb.grade)}
        <span className="px-1 text-white/60">•</span>
        <span className={OUTCOME_LOOK[outcome].text}>{outcome}</span>
      </span>
      {pinned && (
        <span className="absolute top-1.5 left-1.5 flex size-6 items-center justify-center rounded-full bg-chalk text-canvas">
          <Icon name="pushpin" size={14} filled />
        </span>
      )}
      {kind === 'draft' ? (
        <span className="absolute top-1.5 left-1.5 rounded-full bg-chalk px-2 py-0.5 text-[11px] font-bold text-canvas">Draft</span>
      ) : (
        climb.audience === 'me' && (
          <span className="absolute top-1.5 right-1.5 flex size-6 items-center justify-center rounded-full bg-black/65 text-white">
            <Icon name="lock" size={13} />
          </span>
        )
      )}
    </button>
  );
}

/** Stands in for a picture: light in the color of the holds. */
export function HoldGlow({ color }: { color?: string }) {
  const glow = (color && HOLD_COLORS[color]) || 'var(--color-muted)';
  return (
    <span
      aria-hidden="true"
      className="absolute inset-0"
      style={{ background: `radial-gradient(circle at 50% 40%, color-mix(in srgb, ${glow} 38%, var(--color-card)), var(--color-card) 75%)` }}
    />
  );
}

function NoClip({ grade, color }: { grade: number; color?: string }) {
  return (
    <>
      <HoldGlow color={color} />
      <span className="absolute inset-0 flex items-center justify-center text-[34px] text-chalk stat">{gradeLabel(grade)}</span>
    </>
  );
}
