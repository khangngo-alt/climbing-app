import { useLayoutEffect, useRef } from 'react';

import { gradeLabel, GRADES } from '../lib/logic';

const WIDTH = 104;

/** Swipe or tap to pick a grade; whichever lands in the middle is chosen. */
export function GradeSelector({ grade, onChange }: { grade: number; onChange: (grade: number) => void }) {
  const row = useRef<HTMLDivElement>(null);
  const goingTo = useRef<number | null>(null); // set while a tap is scrolling into place

  // open on the current grade, without animating
  const first = useRef(GRADES.indexOf(grade));
  useLayoutEffect(() => {
    row.current?.scrollTo({ left: first.current * WIDTH, behavior: 'instant' });
  }, []);

  const onScroll = () => {
    if (!row.current) return;
    const position = row.current.scrollLeft / WIDTH;
    if (goingTo.current !== null) {
      if (Math.abs(position - goingTo.current) < 0.05) goingTo.current = null;
      return;
    }
    const next = GRADES[Math.min(Math.max(Math.round(position), 0), GRADES.length - 1)];
    if (next !== grade) onChange(next);
  };

  const pick = (index: number) => {
    if (row.current && Math.abs(row.current.scrollLeft / WIDTH - index) > 0.05) goingTo.current = index;
    onChange(GRADES[index]);
    row.current?.scrollTo({ left: index * WIDTH });
  };

  return (
    <div
      ref={row}
      role="group"
      aria-label="Grade"
      onScroll={onScroll}
      // a finger or wheel takes over from a tap that's still scrolling
      onPointerDown={() => (goingTo.current = null)}
      onWheel={() => (goingTo.current = null)}
      className="flex shrink-0 snap-x snap-mandatory overflow-x-auto scroll-smooth [scrollbar-width:none] motion-reduce:scroll-auto"
      style={{ paddingInline: `calc(50% - ${WIDTH / 2}px)` }}
    >
      {GRADES.map((g, i) => (
        <button
          key={g}
          type="button"
          aria-pressed={g === grade}
          onClick={() => pick(i)}
          style={{ width: WIDTH }}
          className={`press flex h-18 shrink-0 snap-center items-center justify-center font-display leading-none ${
            g === grade ? 'text-[64px] text-chalk' : 'text-[30px] text-muted/60'
          }`}
        >
          {gradeLabel(g)}
        </button>
      ))}
    </div>
  );
}
