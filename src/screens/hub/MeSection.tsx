import { Button } from '../../components/Button';
import { Card } from '../../components/Card';
import { useDialog } from '../../components/Dialog';
import { PostCard } from '../../components/PostCard';
import { RULES, SUPPORT_EMAIL } from '../../data/rules';
import { climberName } from '../../data/seed';
import { ME } from '../../lib/logic';
import { useStore } from '../../lib/store';

export function MeSection() {
  const { state, dispatch } = useStore();
  const dialog = useDialog();
  const mine = state.posts.filter((p) => p.authorId === ME).sort((a, b) => b.createdAt - a.createdAt);

  const erase = () =>
    dialog({
      title: 'Delete everything?',
      message: "Your profile, sessions, clips, drafts and posts are erased from this device. This can't be undone.",
      choices: [
        { label: 'Delete everything', kind: 'danger', onClick: () => dispatch({ type: 'reset' }) },
        { label: 'Cancel' },
      ],
    });

  return (
    <>
      <h2 className="text-[17px] font-bold">Your posts</h2>
      {mine.length === 0 ? (
        <p className="text-[13px] text-muted">Nothing shared yet.</p>
      ) : (
        mine.map((p) => <PostCard key={p.id} post={p} />)
      )}

      {state.blockedIds.length > 0 && (
        <Card>
          <h2 className="text-[17px] font-bold">Blocked climbers</h2>
          {state.blockedIds.map((id) => (
            <div key={id} className="flex items-center gap-2">
              <span className="flex-1 text-[15px]">{climberName(id)}</span>
              <Button aria-label={`Unblock ${climberName(id)}`} onClick={() => dispatch({ type: 'unblock', climberId: id })}>
                Unblock
              </Button>
            </div>
          ))}
        </Card>
      )}

      <Card>
        <h2 className="text-[17px] font-bold">Community rules</h2>
        {RULES.map((rule) => (
          <p key={rule} className="text-[15px]">• {rule}</p>
        ))}
        <p className="text-[13px] text-muted select-text">Questions or reports: {SUPPORT_EMAIL}</p>
      </Card>

      <Button kind="danger" onClick={erase}>
        Delete all my data
      </Button>
    </>
  );
}
