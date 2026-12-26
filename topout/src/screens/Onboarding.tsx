import { useState } from 'react';

import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { Chip } from '../components/Chip';
import { useDialog } from '../components/Dialog';
import { Screen } from '../components/Screen';
import { RULES } from '../data/rules';
import { GYMS, seedPosts } from '../data/seed';
import { isObjectionable } from '../lib/logic';
import { useStore } from '../lib/store';

export function Onboarding() {
  const { dispatch } = useStore();
  const dialog = useDialog();
  const [name, setName] = useState('');
  const [gymId, setGymId] = useState(GYMS[0].id);
  const [agreed, setAgreed] = useState(false);
  const trimmed = name.trim();

  const start = () => {
    if (isObjectionable(trimmed)) {
      return dialog({ title: 'Pick a different name', choices: [{ label: 'OK' }] });
    }
    dispatch({ type: 'onboard', profile: { name: trimmed, gymId }, seedPosts: seedPosts(Date.now()) });
  };

  return (
    <Screen title="Topout">
      <p className="text-[15px]">Prop your phone up, film your burns, and see what your gym is sending.</p>

      <Card>
        <h2 className="text-[17px] font-bold">Your name</h2>
        <input
          className="min-h-11 rounded-lg bg-raised px-3 text-base"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. Alex"
          maxLength={24}
          aria-label="Your name"
        />
        <h2 className="text-[17px] font-bold">Home gym</h2>
        <div className="flex flex-wrap gap-2">
          {GYMS.map((g) => (
            <Chip key={g.id} label={g.name} selected={g.id === gymId} onClick={() => setGymId(g.id)} />
          ))}
        </div>
        <p className="text-[13px] text-muted">These gyms are made up for the prototype.</p>
      </Card>

      <Card>
        <h2 className="text-[17px] font-bold">Community rules</h2>
        {RULES.map((rule) => (
          <p key={rule} className="text-[15px]">• {rule}</p>
        ))}
        <div>
          <Chip label={agreed ? 'Agreed ✓' : 'I agree to these'} selected={agreed} onClick={() => setAgreed(!agreed)} />
        </div>
      </Card>

      <Button kind="primary" disabled={!trimmed || !agreed} onClick={start}>
        Start climbing
      </Button>
    </Screen>
  );
}
