import { useRef, useState, type ChangeEvent, type ComponentProps, type ReactNode } from 'react';

import { Avatar } from '../components/Avatar';
import { Button } from '../components/Button';
import { useDialog } from '../components/Dialog';
import { Icon } from '../components/Icon';
import { OverlayScreen } from '../components/Screen';
import { UsernameField } from '../components/UsernameField';
import { TAKEN_USERNAMES } from '../data/seed';
import { emailProblem, isObjectionable, phoneProblem, usernameProblem } from '../lib/logic';
import { useNav } from '../lib/nav';
import { profilePhoto } from '../lib/photo';
import { useStore } from '../lib/store';

const BIO_LENGTH = 150;

export function EditProfileScreen() {
  const { state, dispatch, cloud } = useStore();
  const nav = useNav();
  const dialog = useDialog();
  const picker = useRef<HTMLInputElement>(null);
  const profile = state.profile!;
  const [photo, setPhoto] = useState(profile.photo);
  const [name, setName] = useState(profile.name);
  const [username, setUsername] = useState(profile.username);
  const [bio, setBio] = useState(profile.bio);
  const [email, setEmail] = useState(profile.email ?? '');
  const [phone, setPhone] = useState(profile.phone ?? '');
  const [saving, setSaving] = useState(false);

  const next = {
    ...profile,
    photo,
    name: name.trim(),
    username,
    bio: bio.trim(),
    email: email.trim() || undefined,
    phone: phone.trim() || undefined,
  };
  const wrongEmail = emailProblem(email.trim());
  const wrongPhone = phoneProblem(phone.trim());
  const ready = next.name && !saving && !usernameProblem(username, cloud ? [] : TAKEN_USERNAMES) && !wrongEmail && !wrongPhone;
  const changed = (Object.keys(next) as (keyof typeof next)[]).some((key) => next[key] !== profile[key]);

  const save = async () => {
    if (isObjectionable(next.name) || isObjectionable(next.bio)) {
      return dialog({ title: 'Check your wording', message: "That doesn't fit the community rules.", choices: [{ label: 'Edit' }] });
    }
    if (cloud) {
      setSaving(true);
      const { profile: saved, problem } = await cloud.saveProfile(next);
      setSaving(false);
      if (problem) dialog({ title: saved ? 'Saved, except the picture' : 'Couldn’t save your profile', message: problem, choices: [{ label: 'OK' }] });
      if (!saved) return;
      dispatch({ type: 'setProfile', profile: saved });
    } else {
      dispatch({ type: 'setProfile', profile: next });
    }
    nav.close();
  };

  const close = () => {
    if (!changed) return nav.close();
    dialog({
      title: 'Discard your changes?',
      choices: [{ label: 'Discard changes', kind: 'danger', onClick: nav.close }, { label: 'Keep editing' }],
    });
  };

  const pickPhoto = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = ''; // so picking the same picture again still works
    if (!file) return;
    try {
      setPhoto(await profilePhoto(file));
    } catch {
      dialog({ title: "Couldn't open that picture", message: 'Try a different one.', choices: [{ label: 'OK' }] });
    }
  };

  const changePhoto = () => {
    if (!photo) return picker.current?.click();
    dialog({
      title: 'Profile picture',
      choices: [
        { label: 'Choose a new picture', kind: 'primary', onClick: () => picker.current?.click() },
        { label: 'Remove picture', kind: 'danger', onClick: () => setPhoto(undefined) },
        { label: 'Cancel' },
      ],
    });
  };

  return (
    <OverlayScreen
      title="Edit Profile"
      onClose={close}
      action={
        <Button kind="ghost" className="px-2 text-accent!" disabled={!ready} onClick={() => void save()}>
          {saving ? 'Saving…' : 'Save'}
        </Button>
      }
    >
      <button type="button" aria-label="Change profile picture" onClick={changePhoto} className="flex flex-col items-center gap-2 self-center p-1 active:opacity-70">
        <span className="relative">
          <Avatar name={name} photo={photo} size={104} />
          <span className="absolute right-0 bottom-0 flex size-8 items-center justify-center rounded-full border-2 border-canvas bg-accent text-on-accent">
            <Icon name="camera" size={16} />
          </span>
        </span>
        <span className="text-[14px] font-semibold text-accent">{photo ? 'Change picture' : 'Add a picture'}</span>
      </button>
      <input ref={picker} type="file" accept="image/*" hidden onChange={(e) => void pickPhoto(e)} />

      <Field title="Name">
        <TextInput label="Your name" value={name} onChange={setName} maxLength={24} autoComplete="name" />
      </Field>
      <Field title="Username">
        <UsernameField value={username} onChange={setUsername} />
      </Field>
      <Field title="Bio" note={`${bio.length}/${BIO_LENGTH}`}>
        <textarea
          className="min-h-24 shrink-0 resize-none rounded-xl bg-raised p-3 text-base"
          value={bio}
          onChange={(e) => setBio(e.target.value)}
          placeholder="Your style, your project, your favorite holds"
          maxLength={BIO_LENGTH}
          aria-label="Bio"
        />
      </Field>
      <Field title="Email" problem={wrongEmail}>
        <TextInput label="Email" type="email" inputMode="email" value={email} onChange={setEmail} maxLength={254} placeholder="Optional" autoComplete="email" autoCapitalize="none" />
      </Field>
      <Field title="Phone Number" problem={wrongPhone}>
        <TextInput label="Phone Number" type="tel" inputMode="tel" value={phone} onChange={setPhone} maxLength={24} placeholder="Optional" autoComplete="tel" />
      </Field>
      <p className="text-[13px] text-muted">{cloud
          ? 'Your email and phone number are saved with your account and aren’t shown to other climbers. Changing this email doesn’t change the one you log in with.'
          : 'Your email and phone number stay on this phone and aren’t shown to anyone.'}</p>
    </OverlayScreen>
  );
}

function Field({ title, note, problem, children }: { title: string; note?: string; problem?: string | null; children: ReactNode }) {
  return (
    <div className="flex shrink-0 flex-col gap-1.5">
      <h2 className="text-[15px] font-bold">{title}</h2>
      {children}
      {(problem || note) && (
        <p role={problem ? 'status' : undefined} className={`text-[13px] ${problem ? 'text-danger' : 'text-muted'}`}>
          {problem ?? note}
        </p>
      )}
    </div>
  );
}

type TextInputProps = Omit<ComponentProps<'input'>, 'onChange'> & { label: string; onChange: (text: string) => void };

function TextInput({ label, onChange, ...input }: TextInputProps) {
  return <input {...input} aria-label={label} onChange={(e) => onChange(e.target.value)} className="min-h-11 rounded-xl bg-raised px-3 text-base" />;
}
