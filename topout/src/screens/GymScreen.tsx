import { Avatar } from '../components/Avatar';
import { Button, IconButton } from '../components/Button';
import { Card } from '../components/Card';
import { Chip } from '../components/Chip';
import { useDialog } from '../components/Dialog';
import { Screen } from '../components/Screen';
import { CLIMBERS, GYMS, gymName } from '../data/seed';
import { useNow } from '../hooks/useNow';
import { computeStats, gradeLabel, plural, weekStart } from '../lib/logic';
import { useNav } from '../lib/nav';
import { useStore } from '../lib/store';

export function GymScreen() {
  const { state, dispatch } = useStore();
  const nav = useNav();
  const dialog = useDialog();
  const profile = state.profile!;
  const now = useNow();
  const thisWeek = computeStats(state.sessions.filter((s) => s.gymId === profile.gymId && s.startedAt >= weekStart(now)));
  const others = CLIMBERS.filter((c) => c.gymId === profile.gymId && !state.blockedIds.includes(c.id));

  return (
    <Screen title={gymName(profile.gymId)}>
      <p className="text-[13px] text-muted">Switch your home gym:</p>
      <div className="flex flex-wrap gap-2">
        {GYMS.map((g) => (
          <Chip
            key={g.id}
            label={g.name}
            selected={g.id === profile.gymId}
            onClick={() => dispatch({ type: 'setProfile', profile: { ...profile, gymId: g.id } })}
          />
        ))}
      </div>

      <h2 className="text-[17px] font-bold">On the wall this week</h2>
      <Card>
        <ClimberRow
          name={`${profile.name} (you)`}
          detail={`${plural(thisWeek.sessions, 'session')}${thisWeek.hardest === null ? '' : ` · hardest ${gradeLabel(thisWeek.hardest)}`}`}
        />
        {others.map((c) => (
          <ClimberRow
            key={c.id}
            name={c.name}
            detail={`${plural(c.weekSessions, 'session')} · hardest ${gradeLabel(c.hardest)}`}
            onMore={() =>
              dialog({
                title: c.name,
                choices: [
                  { label: `Block ${c.name}`, kind: 'danger', onClick: () => dispatch({ type: 'block', climberId: c.id }) },
                  { label: 'Cancel' },
                ],
              })
            }
          />
        ))}
      </Card>
      <Button
        onClick={() => {
          nav.setFeedScope('gym');
          nav.goTo('feed');
        }}
      >
        See what this gym is sending
      </Button>
      <p className="text-[13px] text-muted">Other climbers here are sample data until the app has accounts.</p>
    </Screen>
  );
}

function ClimberRow({ name, detail, onMore }: { name: string; detail: string; onMore?: () => void }) {
  return (
    <div className="flex items-center gap-2.5">
      <Avatar name={name} />
      <div className="min-w-0 flex-1">
        <p className="text-[15px]">{name}</p>
        <p className="text-[13px] text-muted">{detail}</p>
      </div>
      {onMore && <IconButton icon="more" className="text-muted" label={`Options for ${name}`} onClick={onMore} />}
    </div>
  );
}
