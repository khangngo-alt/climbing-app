import { useState } from 'react';

import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { Chip } from '../components/Chip';
import { useDialog } from '../components/Dialog';
import { Screen } from '../components/Screen';
import { UsernameField } from '../components/UsernameField';
import { RULES } from '../data/rules';
import { CLIMBERS, GYMS, seedPosts, TAKEN_USERNAMES } from '../data/seed';
import { crewAt, isObjectionable, suggestUsername, usernameProblem } from '../lib/logic';
import { useStore } from '../lib/store';

export function Onboarding() {
  const { dispatch } = useStore();
  const dialog = useDialog();
  const [name, setName] = useState('');
  const [ownUsername, setOwnUsername] = useState<string | null>(null); // null until you edit the suggestion
  const [gymId, setGymId] = useState(GYMS[0].id);
  const [agreed, setAgreed] = useState(false);
  const trimmed = name.trim();
  const username = ownUsername ?? (trimmed ? suggestUsername(trimmed, TAKEN_USERNAMES) : '');

  const start = () => {
    if (isObjectionable(trimmed)) {
      return dialog({ title: 'Pick a different name', choices: [{ label: 'OK' }] });
    }
    dispatch({
      type: 'onboard',
      profile: { name: trimmed, username, bio: '', gymId },
      seedPosts: seedPosts(Date.now()),
      friendIds: crewAt(gymId, CLIMBERS),
    });
  };

  return (
    <Screen title="Topout">
      <p className="text-[15px]">Prop your phone up, film your burns, and see what your friends are sending.</p>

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
        <h2 className="text-[17px] font-bold">Username</h2>
        <UsernameField value={username} onChange={setOwnUsername} />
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

      <Button kind="primary" disabled={!trimmed || !agreed || usernameProblem(username, TAKEN_USERNAMES) !== null} onClick={start}>
        Start climbing
      </Button>
    </Screen>
  );
}
