import { HOLD_COLORS } from '../data/holds';
import { OUTCOME_LOOK } from '../data/outcomes';
import { useGymName } from '../hooks/useGymName';
import { gradeLabel, outcomeOf, plural } from '../lib/logic';
import type { Post } from '../types';

const MAX_STYLES = 2;

/** What was climbed and how it went, written over the bottom of a clip: gym, big grade, outcome and tries. */
export function ClimbSummary({ climb }: { climb: Pick<Post, 'gymId' | 'grade' | 'color' | 'styles' | 'attempts' | 'sent'> }) {
  const gymName = useGymName();
  const styles = climb.styles ?? [];
  const more = styles.length - MAX_STYLES;
  const outcome = outcomeOf(climb);
  const pill = 'flex h-6 items-center rounded-full border border-white/20 bg-black/45 px-2 text-[12px] font-semibold text-white/90';
  return (
    <div className="flex min-w-0 flex-col gap-1 text-white">
      {climb.gymId && <p className="truncate text-[11px] font-semibold tracking-[0.2em] text-white/85 uppercase">{gymName(climb.gymId)}</p>}
      <div className="flex items-center gap-3">
        <span className="font-display text-[48px] leading-none tracking-tight">{gradeLabel(climb.grade)}</span>
        {climb.color && <span role="img" aria-label={`${climb.color} holds`} className="size-3.5 shrink-0 rounded-full" style={{ background: HOLD_COLORS[climb.color] }} />}
        <span className="flex flex-wrap gap-1.5">
          {styles.slice(0, MAX_STYLES).map((s) => (
            <span key={s} className={pill}>
              {s}
            </span>
          ))}
          {more > 0 && (
            <span aria-label={styles.slice(MAX_STYLES).join(', ')} className={pill}>
              +{more}
            </span>
          )}
        </span>
      </div>
      <p className="font-mono text-[13px] uppercase">
        <span className={`font-bold ${OUTCOME_LOOK[outcome].text}`}>{outcome}</span>
        {outcome !== 'Flash' && <span className="text-white/80"> – {plural(climb.attempts, 'try', 'tries')}</span>}
      </p>
    </div>
  );
}
