// What stands between logging in and the app: loading the account, or saying why it can't.
import { useEffect, useEffectEvent, type ReactNode } from 'react';

import { Button } from '../components/Button';
import { useDialog } from '../components/Dialog';
import { FeedSkeleton, Skeleton } from '../components/Skeleton';
import { useToast } from '../components/Toast';
import { useAccount } from '../lib/account';
import { hasOwnData } from '../lib/cloudMap';
import { loadState } from '../lib/savedState';
import { useStore } from '../lib/store';
import { FinishProfile } from './AuthScreen';

export function Splash({ children }: { children?: ReactNode }) {
  return (
    <main className="flex h-full flex-col items-center justify-center gap-4 p-6 pt-safe text-center">
      <p className="text-[30px] leading-none font-black tracking-tighter italic">Topout</p>
      {children}
    </main>
  );
}

export function CloudGate({ children }: { children: ReactNode }) {
  const { state, cloud } = useStore();
  const account = useAccount();
  if (cloud!.status === 'noProfile') return <FinishProfile />;
  if (state.profile) {
    return (
      <>
        <BringOver />
        {children}
      </>
    );
  }
  if (cloud!.status === 'loading') return <Opening />;
  return (
    <Splash>
      <p role="status" className="max-w-80 text-[15px] text-muted">
        {cloud!.status === 'setup' ? 'The server’s database isn’t set up yet.' : 'Couldn’t reach Topout. Check your connection.'}
      </p>
      <Button kind="primary" className="w-full max-w-80" onClick={() => void cloud!.refresh()}>
        Try again
      </Button>
      <Button kind="ghost" onClick={() => void account.signOut()}>
        Sign out
      </Button>
    </Splash>
  );
}

/** The feed's outline, while an account's first data is on its way. */
function Opening() {
  return (
    <main className="flex h-full flex-col overflow-hidden pt-safe">
      <p className="px-4 pt-3 pb-3.5 text-[30px] leading-none font-black tracking-tighter italic">Topout</p>
      <Skeleton className="mx-4 h-11 shrink-0 rounded-full" />
      <div className="mt-3 flex flex-col gap-3.5 p-4 pt-1">
        <FeedSkeleton />
      </div>
    </main>
  );
}

/** The first time you log in, offer to move what you logged on this phone into your account. */
function BringOver() {
  const { cloud } = useStore();
  const dialog = useDialog();
  const toast = useToast();
  const { uid, status } = cloud!;
  const offer = useEffectEvent(() => {
    const asked = `topout-asked:${uid}`;
    try {
      if (localStorage.getItem(asked)) return;
      if (!hasOwnData(loadState(null))) return;
      localStorage.setItem(asked, '1');
    } catch {
      return;
    }
    dialog({
      title: 'Bring your climbs with you?',
      message: 'This device has climbs from before you logged in. They can move into your account. Posts come in as “Only me” until you share them.',
      choices: [
        {
          label: 'Move them',
          kind: 'primary',
          onClick: () => {
            cloud!.bringOver();
            toast('Your climbs are in your account');
          },
        },
        { label: 'Leave them here' },
      ],
    });
  });
  useEffect(() => {
    if (status === 'ready') offer();
  }, [status]);
  return null;
}
