import { IconButton } from '../../components/Button';
import { Card } from '../../components/Card';
import { ClimberRow } from '../../components/ClimberRow';
import { useDialog } from '../../components/Dialog';
import { HomeGym } from '../../components/HomeGym';
import { CLIMBERS } from '../../data/seed';
import { useNow } from '../../hooks/useNow';
import { computeStats, gradeLabel, plural, weekStart } from '../../lib/logic';
import { useStore } from '../../lib/store';

export function GymSection() {
  const { state, dispatch } = useStore();
  const dialog = useDialog();
  const profile = state.profile!;
  const now = useNow();
  const thisWeek = computeStats(state.sessions.filter((s) => s.gymId === profile.gymId && s.startedAt >= weekStart(now)));
  const others = CLIMBERS.filter((c) => c.gymId === profile.gymId && !state.blockedIds.includes(c.id));

  return (
    <>
      <HomeGym />

      <h2 className="text-[17px] font-bold">On the wall this week</h2>
      <Card>
        <ClimberRow
          name={`${profile.name} (you)`}
          photo={profile.photo}
          detail={`${plural(thisWeek.sessions, 'session')}${thisWeek.hardest === null ? '' : ` · hardest ${gradeLabel(thisWeek.hardest)}`}`}
        />
        {others.map((c) => (
          <ClimberRow
            key={c.id}
            name={c.name}
            detail={`${plural(c.weekSessions, 'session')} · hardest ${gradeLabel(c.hardest)}`}
          >
            <IconButton
              icon="more"
              className="text-muted"
              label={`Options for ${c.name}`}
              onClick={() =>
                dialog({
                  title: c.name,
                  choices: [
                    { label: `Block ${c.name}`, kind: 'danger', onClick: () => dispatch({ type: 'block', climberId: c.id }) },
                    { label: 'Cancel' },
                  ],
                })
              }
            />
          </ClimberRow>
        ))}
      </Card>
      <p className="text-[13px] text-muted">
        {others.length > 0 ? 'Other climbers here are sample data until the app has accounts.' : 'You’re the first one here. Other people will show up once the app has accounts.'}
      </p>
    </>
  );
}
