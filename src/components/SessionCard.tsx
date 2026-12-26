import { HOLD_COLORS } from '../data/holds';
import { triesLook } from '../data/outcomes';
import { useGymName } from '../hooks/useGymName';
import { climbName, clock, plural, triesToSend } from '../lib/logic';
import { useNav } from '../lib/nav';
import { useStore } from '../lib/store';
import type { Session } from '../types';
import { Button, IconButton } from './Button';
import { Card } from './Card';
import { useDialog } from './Dialog';

export function SessionCard({ session }: { session: Session }) {
  const gymName = useGymName();
  const { dispatch } = useStore();
  const nav = useNav();
  const dialog = useDialog();
  const date = new Date(session.startedAt).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });

  const seconds = ((session.endedAt ?? session.startedAt) - session.startedAt) / 1000;

  const remove = () =>
    dialog({
      title: 'Delete this session?',
      message: 'This removes it from your stats.',
      choices: [
        { label: 'Delete', kind: 'danger', onClick: () => dispatch({ type: 'deleteSession', sessionId: session.id }) },
        { label: 'Cancel' },
      ],
    });

  return (
    <Card>
      <div className="flex items-center gap-2">
        <div className="flex-1">
          <h3 className="text-[17px] font-bold">{date}</h3>
          <p className="text-[13px] text-muted">
            {gymName(session.gymId)}
            {/* climbs posted without running a session have no length */}
            {seconds > 0 && ` · ${clock(seconds)}`}
          </p>
        </div>
        <IconButton icon="trash" className="text-muted" label={`Delete session from ${date}`} onClick={remove} />
      </div>
      {session.problems.map((p) => {
        const tries = triesToSend(p);
        const name = climbName(p);
        return (
          <div key={p.id} className="flex flex-col gap-1">
            <div className="flex items-center gap-2">
              {p.color && <span className="size-3 rounded-full" style={{ background: HOLD_COLORS[p.color] }} />}
              <span className="flex-1 text-[15px]">{name}</span>
              <span className={`text-[13px] font-semibold ${triesLook(tries)}`}>
                {tries === null ? plural(p.attempts.length, 'try', 'tries') : `sent on ${tries}`}
              </span>
            </div>
            <div className="flex flex-wrap gap-2 empty:hidden">
              {p.attempts.map((a, i) => {
                const video = a.video;
                return video ? (
                  <Button
                    key={a.id}
                    icon="play"
                    aria-label={`Watch ${name} try ${i + 1}`}
                    onClick={() => nav.open({ kind: 'watch', video, title: `${name} · try ${i + 1}` })}
                  >
                    Try {i + 1}
                  </Button>
                ) : null;
              })}
            </div>
          </div>
        );
      })}
    </Card>
  );
}
