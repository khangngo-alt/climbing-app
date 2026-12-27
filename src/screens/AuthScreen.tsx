// The front door when nobody is signed in: log in, or make an account.
import { useState, type ComponentProps, type FormEvent, type ReactNode } from 'react';

import { Logo } from '../components/Logo';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { Chip } from '../components/Chip';
import { useDialog } from '../components/Dialog';
import { GymPicker } from '../components/GymPicker';
import { Screen } from '../components/Screen';
import { PillTabs } from '../components/SegmentedTabs';
import { UsernameField } from '../components/UsernameField';
import { RULES } from '../data/rules';
import { useAccount, type Problem } from '../lib/account';
import { emailProblem, isObjectionable, suggestUsername, usernameProblem } from '../lib/logic';
import { useStore } from '../lib/store';

type Page = 'login' | 'signup';
const PAGES: { id: Page; label: string }[] = [
  { id: 'login', label: 'Log In' },
  { id: 'signup', label: 'Sign Up' },
];
const MIN_PASSWORD = 8;

export function AuthScreen() {
  const account = useAccount();
  const { state } = useStore();
  const dialog = useDialog();
  const [page, setPage] = useState<Page>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const who = useWho();
  const [busy, setBusy] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);

  const joining = page === 'signup';
  const address = email.trim();
  const ready = address !== '' && !emailProblem(address) && (joining ? password.length >= MIN_PASSWORD && who.ready : password !== '');

  const tell = (problem: Problem) =>
    problem &&
    dialog({
      title: problem.title,
      message: problem.message,
      choices: problem.setup ? [{ label: 'Try the demo', kind: 'primary', onClick: account.tryDemo }, { label: 'OK' }] : [{ label: 'OK' }],
    });

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!ready || busy) return;
    if (joining && isObjectionable(who.name)) return dialog({ title: 'Pick a different name', choices: [{ label: 'OK' }] });
    setBusy(true);
    const gym = state.gyms.find((g) => g.id === who.gymId)?.name ?? null;
    const result = joining
      ? await account.signUp({ email: address, password, username: who.username, name: who.name, gym })
      : await account.logIn(address, password);
    setBusy(false);
    if (result === 'check-email') setSentTo(address);
    else tell(result);
  };

  if (sentTo) {
    return (
      <Screen title="Check your email">
        <Card>
          <p className="text-[15px]">We sent a link to {sentTo}. Open it to confirm your account, then log in.</p>
          <p className="text-[13px] text-muted">Nothing there? Look in your spam folder. If this email already has an account, log in instead.</p>
        </Card>
        <Button
          kind="primary"
          onClick={() => {
            setSentTo(null);
            setPage('login');
          }}
        >
          Go to Log In
        </Button>
      </Screen>
    );
  }

  return (
    <Screen title={<Logo className="h-14" />}>
      <p className="text-[15px]">Prop your phone up, film your burns, and see what other climbers are sending.</p>
      <PillTabs label="Account" tabs={PAGES} selected={page} onSelect={setPage} panelId="account-panel" />
      <form id="account-panel" role="tabpanel" aria-labelledby={`tab-${page}`} onSubmit={(e) => void submit(e)} className="flex flex-col gap-3.5">
        <Card>
          <Field title="Email">
            <Input label="Email" type="email" inputMode="email" value={email} onChange={setEmail} autoComplete="email" autoCapitalize="none" maxLength={254} />
          </Field>
          <Field title="Password">
            <Input
              label="Password"
              type="password"
              value={password}
              onChange={setPassword}
              autoComplete={joining ? 'new-password' : 'current-password'}
              maxLength={72}
            />
            {joining && <p className="text-[13px] text-muted">At least {MIN_PASSWORD} characters.</p>}
          </Field>
        </Card>
        {joining && <WhoCards who={who} />}
        <Button type="submit" kind="primary" disabled={!ready || busy}>
          {busy ? 'One moment…' : joining ? 'Create account' : 'Log in'}
        </Button>
      </form>
      <Button kind="ghost" onClick={account.tryDemo}>
        Try the demo
      </Button>
    </Screen>
  );
}

/** For an account without a profile, such as one made in the Supabase dashboard. */
export function FinishProfile() {
  const { state, cloud } = useStore();
  const account = useAccount();
  const dialog = useDialog();
  const who = useWho();
  const [busy, setBusy] = useState(false);

  const save = async () => {
    if (isObjectionable(who.name)) return dialog({ title: 'Pick a different name', choices: [{ label: 'OK' }] });
    setBusy(true);
    const problem = await cloud!.makeProfile({ name: who.name, username: who.username, bio: '', gymId: who.gymId }, state.gyms);
    setBusy(false);
    if (problem) dialog({ title: 'Couldn’t save your profile', message: problem, choices: [{ label: 'OK' }] });
  };
  return (
    <Screen title="Finish your profile">
      <WhoCards who={who} />
      <Button kind="primary" disabled={!who.ready || busy} onClick={() => void save()}>
        Start climbing
      </Button>
      <Button kind="ghost" onClick={() => void account.signOut()}>
        Sign out
      </Button>
    </Screen>
  );
}

function useWho() {
  const [fullName, setFullName] = useState('');
  const [ownUsername, setOwnUsername] = useState<string | null>(null); // null until you edit the suggestion
  const [gymId, setGymId] = useState('');
  const [agreed, setAgreed] = useState(false);
  const name = fullName.trim();
  const username = ownUsername ?? (name ? suggestUsername(name, []) : '');
  const ready = name !== '' && agreed && usernameProblem(username, []) === null;
  return { fullName, setFullName, name, username, setOwnUsername, gymId, setGymId, agreed, setAgreed, ready };
}

function WhoCards({ who }: { who: ReturnType<typeof useWho> }) {
  return (
    <>
      <Card>
        <Field title="Full name">
          <Input label="Full name" value={who.fullName} onChange={who.setFullName} autoComplete="name" maxLength={24} placeholder="e.g. Alex Kim" />
        </Field>
        <Field title="Username">
          <UsernameField value={who.username} onChange={who.setOwnUsername} />
        </Field>
        <Field title="Home gym (optional)">
          <GymPicker selected={who.gymId} onSelect={who.setGymId} />
        </Field>
      </Card>
      <Card>
        <h2 className="text-[17px] font-bold">Community rules</h2>
        {RULES.map((rule) => (
          <p key={rule} className="text-[15px]">• {rule}</p>
        ))}
        <div>
          <Chip label={who.agreed ? 'Agreed ✓' : 'I agree to these'} selected={who.agreed} onClick={() => who.setAgreed(!who.agreed)} />
        </div>
      </Card>
    </>
  );
}

function Field({ title, children }: { title: string; children: ReactNode }) {
  return (
    <>
      <h2 className="text-[17px] font-bold">{title}</h2>
      {children}
    </>
  );
}

type InputProps = Omit<ComponentProps<'input'>, 'onChange'> & { label: string; onChange: (text: string) => void };

function Input({ label, onChange, ...input }: InputProps) {
  return <input {...input} aria-label={label} onChange={(e) => onChange(e.target.value)} className="min-h-11 rounded-lg bg-raised px-3 text-base" />;
}
