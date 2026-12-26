import { IconButton } from '../../components/Button';
import { Card } from '../../components/Card';
import { ClimberRow } from '../../components/ClimberRow';
import { useDialog } from '../../components/Dialog';
import { HomeGym } from '../../components/HomeGym';
import { useClimbers } from '../../hooks/useClimbers';
import { useNow } from '../../hooks/useNow';
import { computeStats, gradeLabel, plural, weekShared, weekStart } from '../../lib/logic';
import { useStore } from '../../lib/store';

export function GymSection() {
  const { state, dispatch, cloud } = useStore();
  const { climbers } = useClimbers();
  const dialog = useDialog();
  const profile = state.profile!;
  const now = useNow();
  const thisWeek = computeStats(state.sessions.filter((s) => s.gymId === profile.gymId && s.startedAt >= weekStart(now)));
  const others = climbers.filter((c) => c.gymId === profile.gymId && profile.gymId !== '' && !state.blockedIds.includes(c.id));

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
            photo={c.photo}
            detail={cloud ? weekShared(c) : `${plural(c.weekSessions, 'session')} · hardest ${gradeLabel(c.hardest)}`}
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
        {cloud
          ? others.length > 0
            ? 'Climbers who picked this home gym. You see what they’ve shared, not their logs.'
            : 'You’re the first one here. Other people show up when they pick this home gym.'
          : others.length > 0
            ? 'Other climbers here are sample data for the demo.'
            : 'You’re the first one here. Sample climbers are only at the sample gyms.'}
      </p>
    </>
  );
}
