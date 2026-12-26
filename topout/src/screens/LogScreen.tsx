// Your tracker: streak, send rate, grade pyramid and session history.
import { Card } from '../components/Card';
import { Screen } from '../components/Screen';
import { SendPyramid } from '../components/SendPyramid';
import { SessionCard } from '../components/SessionCard';
import { useNow } from '../hooks/useNow';
import { computeStats, gradeLabel, weekStreak } from '../lib/logic';
import { useStore } from '../lib/store';

export function LogScreen() {
  const { state } = useStore();
  const now = useNow();
  const stats = computeStats(state.sessions);
  const finished = state.sessions.filter((s) => s.id !== state.activeSessionId);

  return (
    <Screen title="Log">
      <div className="grid grid-cols-3 gap-2">
        <Tile label="Week streak" value={String(weekStreak(state.sessions, now))} />
        <Tile label="Sessions" value={String(stats.sessions)} />
        <Tile label="Sends" value={String(stats.sends)} />
        <Tile label="Send rate" value={`${stats.sendRate}%`} />
        <Tile label="Flashes" value={String(stats.flashes)} />
        <Tile label="Hardest" value={stats.hardest === null ? '–' : gradeLabel(stats.hardest)} />
      </div>

      <Card>
        <h2 className="text-[17px] font-bold">Send pyramid</h2>
        <SendPyramid pyramid={stats.pyramid} />
      </Card>

      <h2 className="text-[17px] font-bold">History</h2>
      {finished.length === 0 && <p className="text-[13px] text-muted">Finished sessions show up here.</p>}
      {finished.map((session) => (
        <SessionCard key={session.id} session={session} />
      ))}
    </Screen>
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
