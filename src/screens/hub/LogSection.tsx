// Your tracker: drafts, streak, send rate and session history.
import { Button } from '../../components/Button';
import { SessionCard } from '../../components/SessionCard';
import { useNow } from '../../hooks/useNow';
import { computeStats, weekStreak } from '../../lib/logic';
import { useNav } from '../../lib/nav';
import { useStore } from '../../lib/store';

export function LogSection() {
  const { state } = useStore();
  const { open } = useNav();
  const now = useNow();
  const stats = computeStats(state.sessions);
  const finished = state.sessions.filter((s) => s.id !== state.activeSessionId);

  return (
    <>
      {state.drafts.length > 0 && (
        <Button onClick={() => open({ kind: 'sheet', name: 'drafts' })}>Drafts ({state.drafts.length})</Button>
      )}
      <div className="grid grid-cols-2 gap-2">
        <Tile label="Week streak" value={String(weekStreak(state.sessions, now))} />
        <Tile label="Sends" value={String(stats.sends)} />
        <Tile label="Send rate" value={`${stats.sendRate}%`} />
        <Tile label="Flashes" value={String(stats.flashes)} />
      </div>

      <h2 className="text-[17px] font-bold">History</h2>
      {finished.length === 0 && <p className="text-[13px] text-muted">Finished sessions show up here.</p>}
      {finished.map((session) => (
        <SessionCard key={session.id} session={session} />
      ))}
    </>
  );
}

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <div role="group" aria-label={`${label}: ${value}`} className="rounded-2xl bg-card p-3">
      <p className="text-2xl font-extrabold tabular-nums">{value}</p>
      <p className="text-[13px] text-muted">{label}</p>
    </div>
  );
}
