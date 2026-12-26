// The heart of the app: a climbing session, its problems and every attempt.
import { useState } from 'react';

import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { Chip } from '../components/Chip';
import { useDialog } from '../components/Dialog';
import { ProblemCard } from '../components/ProblemCard';
import { ProblemPicker } from '../components/ProblemPicker';
import { Screen } from '../components/Screen';
import { GYMS, gymName } from '../data/seed';
import { useNow } from '../hooks/useNow';
import { useWakeLock } from '../hooks/useWakeLock';
import { clock, computeStats, makeId, plural } from '../lib/logic';
import { useNav } from '../lib/nav';
import { useStore } from '../lib/store';
import type { Session } from '../types';

export function ClimbScreen() {
  const { state } = useStore();
  const session = state.sessions.find((s) => s.id === state.activeSessionId);
  return session ? <ActiveSession session={session} /> : <StartSession />;
}

function StartSession() {
  const { state, dispatch } = useStore();
  const [gymId, setGymId] = useState(state.profile?.gymId ?? GYMS[0].id);

  return (
    <Screen title="Climb">
      <Card>
        <h2 className="text-[17px] font-bold">Lock in between burns</h2>
        <p className="text-[15px]">
          Start a session, prop your phone against something solid, and film each attempt with a countdown so you have
          time to chalk up and pull on.
        </p>
      </Card>
      <h2 className="text-[17px] font-bold">Where are you climbing?</h2>
      <div className="flex flex-wrap gap-2">
        {GYMS.map((g) => (
          <Chip key={g.id} label={g.name} selected={g.id === gymId} onClick={() => setGymId(g.id)} />
        ))}
      </div>
      <Button kind="primary" onClick={() => dispatch({ type: 'startSession', id: makeId(), gymId, at: Date.now() })}>
        Start session
      </Button>
    </Screen>
  );
}

function Elapsed({ since }: { since: number }) {
  // its own component so only the clock re-renders every second
  const now = useNow(1000);
  return <p className="text-5xl font-extrabold tabular-nums">{clock((now - since) / 1000)}</p>;
}

function ActiveSession({ session }: { session: Session }) {
  const { dispatch } = useStore();
  const nav = useNav();
  const dialog = useDialog();
  const stats = computeStats([session]);
  const [adding, setAdding] = useState(false);
  const showPicker = adding || session.problems.length === 0;
  useWakeLock();

  const end = () =>
    dialog({
      title: 'End this session?',
      choices: [
        {
          label: 'End session',
          kind: 'primary',
          onClick: () => {
            dispatch({ type: 'endSession', at: Date.now() });
            if (stats.attempts === 0) {
              dialog({ title: 'Nothing logged', message: 'So nothing was saved.', choices: [{ label: 'OK' }] });
              return;
            }
            nav.openHub('log');
            dialog({
              title: 'Session saved',
              message: `${plural(stats.attempts, 'attempt')}, ${plural(stats.sends, 'send')} on ${plural(stats.problems, 'problem')}.`,
              choices: [{ label: 'Nice', kind: 'primary' }],
            });
          },
        },
        { label: 'Keep climbing' },
      ],
    });

  return (
    <Screen title="Session">
      <Card>
        <p className="text-[13px] text-muted">{gymName(session.gymId)}</p>
        <Elapsed since={session.startedAt} />
        <p className="text-[15px]">
          {plural(stats.attempts, 'attempt')} · {plural(stats.sends, 'send')}
        </p>
      </Card>

      {showPicker ? (
        <ProblemPicker
          onAdd={(grade, color) => {
            dispatch({ type: 'addProblem', id: makeId(), grade, color });
            setAdding(false);
          }}
          onCancel={session.problems.length > 0 ? () => setAdding(false) : undefined}
        />
      ) : (
        <Button icon="climb" onClick={() => setAdding(true)}>
          New problem
        </Button>
      )}

      {session.problems.map((p) => (
        <ProblemCard key={p.id} problem={p} gymId={session.gymId} />
      ))}

      <Button kind="danger" onClick={end}>
        End session
      </Button>
    </Screen>
  );
}
