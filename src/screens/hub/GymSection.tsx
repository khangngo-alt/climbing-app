import { IconButton } from '../../components/Button';
import { Card } from '../../components/Card';
import { ClimberRow } from '../../components/ClimberRow';
import { Chip } from '../../components/Chip';
import { useDialog } from '../../components/Dialog';
import { CLIMBERS, GYMS } from '../../data/seed';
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
      <p className="text-[13px] text-muted">Other climbers here are sample data until the app has accounts.</p>
    </>
  );
}
