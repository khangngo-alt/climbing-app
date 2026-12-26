import type { ReactNode } from 'react';

import { HOLD_COLORS } from '../data/holds';
import { OUTCOME_LOOK } from '../data/outcomes';
import { gradeLabel, outcomeOf } from '../lib/logic';
import type { Post } from '../types';

const MAX_STYLES = 2;

/** What was climbed and how it went: style, grade and outcome. */
export function ClimbBadges({ post, onVideo = false }: { post: Pick<Post, 'grade' | 'color' | 'styles' | 'attempts' | 'sent'>; onVideo?: boolean }) {
  const styles = post.styles ?? [];
  const more = styles.length - MAX_STYLES;
  const outcome = outcomeOf(post);
  const look = onVideo ? 'border-white/15 bg-black/85 backdrop-blur-md' : 'border-line bg-raised';
  const badge = (key: string, content: ReactNode, extra = '') => (
    <span key={key} className={`flex h-7 items-center gap-1.5 rounded-full border px-2 text-[12px] font-bold ${look} ${extra}`}>
      {content}
    </span>
  );
  return (
    <div className={`flex flex-wrap gap-1 ${onVideo ? 'pointer-events-none absolute inset-x-3 bottom-3 z-10' : ''}`}>
      {styles.slice(0, MAX_STYLES).map((s) => badge(s, s))}
      {more > 0 && badge('more', <span aria-label={styles.slice(MAX_STYLES).join(', ')}>+{more}</span>)}
      {badge(
        'grade',
        <>
          {post.color && <span className="size-2.5 rounded-full" style={{ background: HOLD_COLORS[post.color] }} />}
          {gradeLabel(post.grade)}
        </>,
        'text-[13px] stat',
      )}
      {badge('outcome', outcome, OUTCOME_LOOK[outcome].text)}
    </div>
  );
}
