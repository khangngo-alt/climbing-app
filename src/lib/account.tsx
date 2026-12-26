// Who's using the app: someone with an account, a visitor trying the demo, or nobody yet.
import type { Session as Login } from '@supabase/supabase-js';
import { createContext, useContext, useEffect, useEffectEvent, useRef, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';

import { dropQueue } from './cloudSync';
import { forgetState } from './savedState';
import { notSetUp, passing, supabase } from './supabase';

const DEMO = 'topout-demo';
const LAST = 'topout-account';

export type SignUp = { email: string; password: string; username: string; name: string; gym: string | null };
/** null: it worked. */
export type Problem = { title: string; message?: string; setup?: true } | null;

type Account = {
  /** is there a server at all? */
  hasServer: boolean;
  mode: 'loading' | 'demo' | 'out' | 'in';
  uid: string | null;
  tryDemo: () => void;
  leaveDemo: () => void;
  signUp: (details: SignUp) => Promise<Problem | 'check-email'>;
  logIn: (email: string, password: string) => Promise<Problem>;
  /** end the session and clear this account from the device */
  signOut: () => Promise<Problem>;
  /** the account no longer exists, so there's no session to end */
  forget: () => void;
};

const AccountContext = createContext<Account | null>(null);

const OFFLINE: Problem = { title: 'Couldn’t reach Topout', message: 'Check your connection, then try again.' };
const SETUP: Problem = { title: 'The server isn’t ready yet', message: 'Accounts will work once its database is set up. You can try the demo until then.', setup: true };

const remember = (key: string, value: string | null) => {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // storage blocked: it only lasts for this visit
  }
};
const recall = (key: string) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};

function explain(error: { code?: string; message: string; status?: number }): Problem {
  switch (error.code) {
    case 'invalid_credentials':
      return { title: 'That didn’t match', message: 'Check your email and password.' };
    case 'email_not_confirmed':
      return { title: 'Confirm your email first', message: 'Open the link we sent you, then log in.' };
    case 'user_already_exists':
    case 'email_exists':
      return { title: 'That email already has an account', message: 'Log in instead.' };
    case 'weak_password':
      return { title: 'Pick a stronger password', message: error.message };
    case 'email_address_invalid':
      return { title: 'That email won’t work', message: 'Check it for typos, or use another one.' };
    case 'over_email_send_rate_limit':
    case 'over_request_rate_limit':
      return { title: 'Too many tries', message: 'Wait a few minutes, then try again.' };
  }
  if (!error.status) return OFFLINE;
  return { title: 'Something went wrong', message: error.message };
}

export function AccountProvider({ children }: { children: ReactNode }) {
  const [uid, setUid] = useState<string | null>(null);
  const [checked, setChecked] = useState(supabase === null);
  const [demo, setDemo] = useState(() => supabase === null || recall(DEMO) !== null);

  const leaving = useRef<string | null>(null); // whose data to clear once the session has ended

  /** Close the account's screens first, so nothing writes its data back after it's cleared. */
  const clear = (id: string) => {
    leaving.current = null;
    flushSync(() => setUid(null));
    forgetState(id);
    dropQueue(id);
  };

  const loginChanged = useEffectEvent((event: string, login: Login | null) => {
    if (event === 'SIGNED_OUT' && leaving.current) clear(leaving.current);
    let id = login?.user.id ?? null;
    // opened without a connection: an old login can't be renewed, but what's saved here can be shown
    if (event === 'INITIAL_SESSION' && !id && !navigator.onLine) id = recall(LAST);
    remember(LAST, id);
    if (id) {
      remember(DEMO, null);
      setDemo(false);
    }
    setUid(id);
    setChecked(true);
  });

  useEffect(() => {
    if (!supabase) return;
    const { data } = supabase.auth.onAuthStateChange((event, login) => loginChanged(event, login));
    return () => data.subscription.unsubscribe();
  }, []);

  const chooseDemo = (on: boolean) => {
    remember(DEMO, on ? '1' : null);
    setDemo(on);
  };

  const account: Account = {
    hasServer: supabase !== null,
    mode: uid ? 'in' : demo ? 'demo' : checked ? 'out' : 'loading',
    uid,
    tryDemo: () => chooseDemo(true),
    leaveDemo: () => chooseDemo(false),
    signUp: async ({ email, password, username, name, gym }) => {
      const free = await supabase!.rpc('username_available', { name: username });
      // ask first: without the tables, signing up would make an account with no profile
      if (free.error) return notSetUp(free.error) ? SETUP : OFFLINE;
      if (!free.data) return { title: 'That username is taken', message: 'Try another one.' };
      const { data, error } = await supabase!.auth.signUp({
        email,
        password,
        options: { data: { username, full_name: name, home_gym: gym ?? '' }, emailRedirectTo: window.location.origin + window.location.pathname },
      });
      if (error) return explain(error);
      return data.session ? null : 'check-email';
    },
    logIn: async (email, password) => {
      const { error } = await supabase!.auth.signInWithPassword({ email, password });
      return error && explain(error);
    },
    signOut: async () => {
      leaving.current = uid;
      const { error } = await supabase!.auth.signOut({ scope: 'local' });
      if (!error) return null;
      leaving.current = null;
      return passing({ code: error.code, status: error.status ?? 0 }) ? OFFLINE : explain(error);
    },
    forget: () => {
      if (uid) clear(uid);
      // its login died with it; this only clears what's stored here
      void supabase!.auth.signOut({ scope: 'local' }).catch(() => {});
    },
  };
  return <AccountContext.Provider value={account}>{children}</AccountContext.Provider>;
}

export function useAccount(): Account {
  const account = useContext(AccountContext);
  if (!account) throw new Error('useAccount must be used inside AccountProvider');
  return account;
}
