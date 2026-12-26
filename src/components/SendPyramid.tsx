import { gradeLabel } from '../lib/logic';

/** `pyramid[grade]` is how many problems of that grade you've sent. */
export function SendPyramid({ pyramid }: { pyramid: Record<number, number> }) {
  const rows = Object.entries(pyramid)
    .map(([grade, count]) => ({ count, grade: Number(grade) }))
    .sort((a, b) => b.grade - a.grade);
  if (rows.length === 0) return <p className="text-[13px] text-muted">Your sends will stack up here, by grade.</p>;

  const biggest = Math.max(...rows.map((row) => row.count));
  return rows.map((row) => (
    <div key={row.grade} role="group" aria-label={`${gradeLabel(row.grade)}: ${row.count}`} className="flex items-center gap-2">
      <span className="w-9 text-[13px] text-muted">{gradeLabel(row.grade)}</span>
      <span className="h-3.5 flex-1 rounded-full bg-raised">
        <span className="block h-full rounded-full bg-accent" style={{ width: `${(row.count / biggest) * 100}%` }} />
      </span>
      <span className="w-6 text-right text-[15px] tabular-nums">{row.count}</span>
    </div>
  ));
}
