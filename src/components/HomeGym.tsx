import { useGymName } from '../hooks/useGymName';
import { useStore } from '../lib/store';
import { Card } from './Card';
import { GymPicker } from './GymPicker';

/** Your home gym, and ways to change it. */
export function HomeGym() {
  const { state, dispatch } = useStore();
  const profile = state.profile!;
  return (
    <Card>
      <div>
        <p className="text-[13px] text-muted">Your home gym</p>
        <h2 className="text-[20px] font-extrabold">{useGymName()(profile.gymId)}</h2>
      </div>
      <GymPicker selected={profile.gymId} onSelect={(gymId) => dispatch({ type: 'setProfile', profile: { ...profile, gymId } })} />
    </Card>
  );
}
