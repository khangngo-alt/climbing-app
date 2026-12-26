import { HOLD_COLORS } from '../data/holds';
import { triesLook } from '../data/outcomes';
import { bestClip, climbName, newAttempt, plural, triesToSend } from '../lib/logic';
import { useNav } from '../lib/nav';
import { useStore } from '../lib/store';
import type { Problem } from '../types';
import { Button, IconButton } from './Button';
import { Card } from './Card';
import { useDialog } from './Dialog';

export function ProblemCard({ problem, gymId }: { problem: Problem; gymId: string }) {
  const { dispatch } = useStore();
  const nav = useNav();
  const dialog = useDialog();
  const tries = triesToSend(problem);
  const count = problem.attempts.length;
  const name = climbName(problem);

  const log = (sent: boolean) => dispatch({ type: 'addAttempt', problemId: problem.id, attempt: newAttempt(sent) });

  const share = () => {
    const video = bestClip(problem);
    nav.open({
      kind: 'details',
      draft: {
        clip: video && { kind: 'ref', video },
        grade: problem.grade,
        color: problem.color,
        attempts: tries ?? count,
        sent: tries !== null,
        gymId,
        logged: true,
      },
    });
  };

  const remove = () =>
    dialog({
      title: `Remove ${name}?`,
      message: 'Its attempts and unshared clips are deleted.',
      choices: [
        { label: 'Remove', kind: 'danger', onClick: () => dispatch({ type: 'deleteProblem', problemId: problem.id }) },
        { label: 'Cancel' },
      ],
    });

  return (
    <Card>
      <div className="flex items-center gap-2">
        {problem.color && <span className="size-4.5 rounded-full" style={{ background: HOLD_COLORS[problem.color] }} />}
        <h2 className="flex-1 text-[17px] font-bold">{name}</h2>
        <span className={`text-[13px] font-semibold ${triesLook(tries)}`}>
          {tries === null ? plural(count, 'try', 'tries') : tries === 1 ? 'Flashed' : `Sent on try ${tries}`}
        </span>
      </div>

      {count > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {problem.attempts.map((a, i) => {
            const label = `Attempt ${i + 1}, ${a.sent ? 'sent' : 'fell'}`;
            const video = a.video;
            return video ? (
              <IconButton
                key={a.id}
                icon="play"
                label={`Watch ${label}`}
                className={a.sent ? 'text-send' : 'text-chalk'}
                onClick={() => nav.open({ kind: 'watch', video, title: `${name} · ${label}` })}
              />
            ) : (
              <span key={a.id} role="img" aria-label={label} className={`mx-1 size-3.5 rounded-full ${a.sent ? 'bg-send' : 'bg-muted/40'}`} />
            );
          })}
        </div>
      )}

      <Button kind="primary" aria-label={`Record attempt on ${name}`} onClick={() => nav.open({ kind: 'record', problemId: problem.id })}>
        Record attempt
      </Button>
      <div className="flex gap-2">
        <Button className="flex-1" aria-label={`Log a fall on ${name}`} onClick={() => log(false)}>
          + Fall
        </Button>
        <Button className="flex-1" aria-label={`Log a send on ${name}`} onClick={() => log(true)}>
          + Send
        </Button>
      </div>
      <div className="flex items-center gap-2">
        {count > 0 && (
          <>
            <Button kind="ghost" icon="undo" onClick={() => dispatch({ type: 'undoAttempt', problemId: problem.id })}>
              Undo
            </Button>
            <Button kind="ghost" aria-label={`Share ${name}`} onClick={share}>
              Share
            </Button>
          </>
        )}
        <span className="flex-1" />
        <IconButton icon="trash" className="text-muted" label={`Remove ${name}`} onClick={remove} />
      </div>
    </Card>
  );
}
