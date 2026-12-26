import { useState } from 'react';

import { Button } from '../components/Button';
import { useDialog } from '../components/Dialog';
import { OverlayScreen } from '../components/Screen';
import { UsernameField } from '../components/UsernameField';
import { TAKEN_USERNAMES } from '../data/seed';
import { isObjectionable, usernameProblem } from '../lib/logic';
import { useNav } from '../lib/nav';
import { useStore } from '../lib/store';

const BIO_LENGTH = 150;

export function EditProfileScreen() {
  const { state, dispatch } = useStore();
  const nav = useNav();
  const dialog = useDialog();
  const profile = state.profile!;
  const [name, setName] = useState(profile.name);
  const [username, setUsername] = useState(profile.username);
  const [bio, setBio] = useState(profile.bio);
  const trimmed = name.trim();

  const save = () => {
    if (isObjectionable(trimmed) || isObjectionable(bio)) {
      return dialog({ title: 'Check your wording', message: "That doesn't fit the community rules.", choices: [{ label: 'Edit' }] });
    }
    dispatch({ type: 'setProfile', profile: { ...profile, name: trimmed, username, bio: bio.trim() } });
    nav.close();
  };

  return (
    <OverlayScreen
      title="Edit Profile"
      onClose={nav.close}
      footer={
        <Button kind="primary" disabled={!trimmed || usernameProblem(username, TAKEN_USERNAMES) !== null} onClick={save}>
          Save
        </Button>
      }
    >
      <h2 className="text-[17px] font-bold">Name</h2>
      <input
        className="min-h-11 shrink-0 rounded-lg bg-raised px-3 text-base"
        value={name}
        onChange={(e) => setName(e.target.value)}
        maxLength={24}
        aria-label="Your name"
      />
      <h2 className="text-[17px] font-bold">Username</h2>
      <UsernameField value={username} onChange={setUsername} />
      <h2 className="text-[17px] font-bold">Bio</h2>
      <textarea
        className="min-h-24 shrink-0 resize-none rounded-lg bg-raised p-3 text-base"
        value={bio}
        onChange={(e) => setBio(e.target.value)}
        placeholder="Your style, your project, your favorite holds"
        maxLength={BIO_LENGTH}
        aria-label="Bio"
      />
      <p className="text-[13px] text-muted">
        {bio.length}/{BIO_LENGTH}
      </p>
    </OverlayScreen>
  );
}
