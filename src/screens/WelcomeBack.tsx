import { Avatar } from '../components/Avatar';
import { Button } from '../components/Button';
import { useAccount } from '../lib/account';
import { useStore } from '../lib/store';
import type { Profile } from '../types';

/** Shown while signed out of the demo, which has no password, so signing in is just one tap. */
export function WelcomeBack({ profile }: { profile: Profile }) {
  const { dispatch } = useStore();
  const account = useAccount();
  return (
    <main className="flex h-full flex-col items-center justify-center gap-4 p-6 pt-safe text-center">
      <p className="text-[30px] leading-none font-black tracking-tighter italic">Topout</p>
      <Avatar name={profile.name} photo={profile.photo} size={96} />
      <div className="max-w-full">
        <h1 className="text-[22px] font-extrabold">Welcome back</h1>
        <p className="truncate text-[15px] tracking-tight text-muted">@{profile.username}</p>
      </div>
      <Button kind="primary" className="w-full max-w-80" onClick={() => dispatch({ type: 'signIn' })}>
        Sign back in
      </Button>
      <p className="max-w-80 text-[13px] text-muted">
        Your log, clips and posts are still on this phone. The demo has no password, so anyone holding it can sign in here.
      </p>
      {account.hasServer && (
        <Button kind="ghost" onClick={account.leaveDemo}>
          Use an account
        </Button>
      )}
    </main>
  );
}
