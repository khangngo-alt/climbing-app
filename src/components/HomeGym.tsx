import { useState } from 'react';

import { useGymName } from '../hooks/useGymName';
import { useStore } from '../lib/store';
import { Button } from './Button';
import { Card } from './Card';
import { GymPicker } from './GymPicker';
import { Icon } from './Icon';

/** Your home gym. The ways to change it stay folded away until you want them. */
export function HomeGym() {
  const { state, dispatch } = useStore();
  const profile = state.profile!;
  const name = useGymName()(profile.gymId);
  const [changing, setChanging] = useState(false);
  const none = profile.gymId === '';
  return (
    <Card>
      <div className="flex items-center gap-3 p-0.5">
        <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-accent/15 text-accent">
          <Icon name="pin" size={24} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[13px] text-muted">Your home gym</p>
          <h2 className="text-[18px] leading-tight font-bold break-words">{name}</h2>
        </div>
        {!none && (
          <Button aria-label={changing ? 'Keep this gym' : 'Change home gym'} onClick={() => setChanging(!changing)}>
            {changing ? 'Cancel' : 'Change'}
          </Button>
        )}
      </div>
      {(none || changing) && (
        <div className="border-t border-line pt-3.5">
          <GymPicker
            selected={profile.gymId}
            onSelect={(gymId) => {
              dispatch({ type: 'setProfile', profile: { ...profile, gymId } });
              setChanging(false);
            }}
          />
        </div>
      )}
    </Card>
  );
}
