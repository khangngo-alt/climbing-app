import { useState, type ReactNode } from 'react';

import { Avatar } from '../components/Avatar';
import { Button } from '../components/Button';
import { ClipThumb } from '../components/ClipThumb';
import { useDialog } from '../components/Dialog';
import { Icon, type IconName } from '../components/Icon';
import { OverlayScreen } from '../components/Screen';
import { useToast } from '../components/Toast';
import { DISCORD_URL, RULES, SUPPORT_EMAIL, SUPPORT_READY } from '../data/rules';
import { useClimbers } from '../hooks/useClimbers';
import { useNow } from '../hooks/useNow';
import { useVideoSource } from '../hooks/useVideoSource';
import { useAccount } from '../lib/account';
import { climbName, plural, TRASH_DAYS, trashDaysLeft } from '../lib/logic';
import { useNav } from '../lib/nav';
import { useStore } from '../lib/store';
import type { DeletedPost } from '../types';

const PAGES = {
  notifications: { title: 'Notifications', page: <Notifications /> },
  privacy: { title: 'Privacy', page: <Privacy /> },
  blocked: { title: 'Blocked Accounts', page: <Blocked /> },
  deleted: { title: 'Recently Deleted', page: <RecentlyDeleted /> },
  help: { title: 'Help & Support', page: <Help /> },
};

export function SettingsScreen() {
  const { state, dispatch, cloud } = useStore();
  const account = useAccount();
  const nav = useNav();
  const dialog = useDialog();
  const toast = useToast();
  const [page, setPage] = useState<keyof typeof PAGES | null>(null);
  const profile = state.profile!;

  if (page) {
    return (
      // the key starts each page at its top
      <OverlayScreen key={page} back title={PAGES[page].title} onClose={() => setPage(null)}>
        {PAGES[page].page}
      </OverlayScreen>
    );
  }

  const feedback = () => {
    if (SUPPORT_READY) window.location.href = `mailto:${SUPPORT_EMAIL}?subject=Topout%20feedback`;
    else toast('Feedback is coming soon');
  };
  const discord = () => {
    if (DISCORD_URL) window.open(DISCORD_URL, '_blank', 'noreferrer');
    else toast('Our Discord is coming soon');
  };
  const endSession = async () => {
    const problem = await account.signOut();
    if (problem) dialog({ title: problem.title, message: problem.message, choices: [{ label: 'OK' }] });
  };
  /** Signing out clears this device, so first send whatever only exists here. */
  const leaveAccount = async () => {
    toast('Signing out…');
    const unsent = await cloud!.settle();
    if (unsent === 0) return endSession();
    dialog({
      title: 'Some things haven’t been saved yet',
      message: `${plural(unsent, 'change')} or clips are only on this device. Signing out now loses them.`,
      choices: [{ label: 'Sign out anyway', kind: 'danger', onClick: () => void endSession() }, { label: 'Stay signed in' }],
    });
  };
  const signOut = () =>
    dialog({
      title: 'Are you sure you want to sign out?',
      message: cloud ? 'Your climbs are saved in your account. Log in again to see them.' : 'Your log, clips and posts stay on this phone.',
      choices: [
        { label: 'Sign out', kind: 'danger', onClick: () => (cloud ? void leaveAccount() : dispatch({ type: 'signOut' })) },
        { label: 'Cancel' },
      ],
    });

  return (
    <OverlayScreen key="settings" back title="Settings" onClose={nav.close}>
      <button
        type="button"
        aria-label={`Edit profile, ${profile.name}, @${profile.username}`}
        onClick={() => nav.open({ kind: 'editProfile', fromSettings: true })}
        className="flex items-center gap-3.5 rounded-3xl border border-line bg-card p-4 text-left active:opacity-70"
      >
        <Avatar name={profile.name} photo={profile.photo} size={56} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[17px] font-bold">{profile.name}</span>
          <span className="block truncate text-[15px] tracking-tight text-muted">@{profile.username}</span>
        </span>
        <Icon name="next" size={20} className="text-muted" />
      </button>

      <Rows title="Account / Preferences">
        <Row icon="bell" label="Notifications" onClick={() => setPage('notifications')} />
        <Row icon="shield" label="Privacy" onClick={() => setPage('privacy')} />
        <Row icon="block" label="Blocked Accounts" count={state.blockedIds.length} onClick={() => setPage('blocked')} />
        <Row icon="trash" label="Recently Deleted" count={state.trash.length} onClick={() => setPage('deleted')} />
      </Rows>
      <Rows title="Support">
        <Row icon="help" label="Help & Support" onClick={() => setPage('help')} />
        <Row icon="edit" label="Send Feedback" onClick={feedback} />
        <Row icon="comment" label="Join our Discord" onClick={discord} />
      </Rows>

      <Button kind="danger" className="mt-3" onClick={signOut}>
        Sign Out
      </Button>
    </OverlayScreen>
  );
}

function Rows({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="flex flex-col gap-2 pt-1">
      <h2 className="px-1 text-[13px] font-semibold text-muted">{title}</h2>
      <div className="flex flex-col divide-y divide-line rounded-3xl border border-line bg-card px-4">{children}</div>
    </section>
  );
}

function Row({ icon, label, count = 0, onClick }: { icon: IconName; label: string; count?: number; onClick: () => void }) {
  return (
    <button type="button" aria-label={label} onClick={onClick} className="flex min-h-13 items-center gap-3.5 text-left active:opacity-70">
      <Icon name={icon} size={20} className="text-muted" />
      <span className="min-w-0 flex-1 truncate text-base">{label}</span>
      {count > 0 && <span className="text-[15px] text-muted tabular-nums">{count}</span>}
      <Icon name="next" size={18} className="text-muted" />
    </button>
  );
}

function Empty({ icon, children }: { icon: IconName; children: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 px-6 py-20 text-center text-[15px] text-muted">
      <Icon name={icon} size={30} />
      <p>{children}</p>
    </div>
  );
}

function Info({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-1.5 rounded-3xl bg-card p-4">
      <h2 className="text-[17px] font-bold">{title}</h2>
      {children}
    </section>
  );
}

function Notifications() {
  return <Empty icon="bell">Topout doesn’t send notifications yet. You’ll choose which ones you get here.</Empty>;
}

function Privacy() {
  const { dispatch, cloud } = useStore();
  const account = useAccount();
  const dialog = useDialog();
  const toast = useToast();
  const eraseAccount = async () => {
    toast('Deleting your account…');
    try {
      await cloud!.deleteAccount();
      account.forget();
      dialog({ title: 'Your account is deleted', choices: [{ label: 'OK' }] });
    } catch {
      dialog({ title: 'Couldn’t finish deleting', message: 'Some of it may be gone already. Check your connection, then try again.', choices: [{ label: 'OK' }] });
    }
  };
  const erase = () =>
    dialog({
      title: 'Delete everything?',
      message: cloud
        ? "Your account, log, clips, drafts, posts, comments and messages are erased for good, for the people you wrote to as well. This can't be undone."
        : "Your profile, sessions, clips, drafts and posts are erased from this device. This can't be undone.",
      choices: [
        { label: 'Delete everything', kind: 'danger', onClick: () => (cloud ? void eraseAccount() : dispatch({ type: 'reset' })) },
        { label: 'Cancel' },
      ],
    });
  return (
    <>
      {cloud ? (
        <>
          <Info title="What only you can see">
            <p className="text-[15px]">Your email, phone number, climbing log, drafts, saved songs, deleted posts and “Only me” posts. They’re stored in your account.</p>
          </Info>
          <Info title="Who can read your messages">
            <p className="text-[15px]">You and the person you’re writing to. They aren’t end-to-end encrypted, so the people who run Topout could read them too, for example to look into a report.</p>
          </Info>
          <Info title="What stays on this device">
            <p className="text-[15px]">Clips you film in a session but don’t post. Only the attempts are saved to your account.</p>
          </Info>
        </>
      ) : (
        <Info title="What stays on this phone">
          <p className="text-[15px]">Everything you add: your profile, email, phone number, log, clips, posts, comments and messages. The demo doesn’t send them anywhere.</p>
        </Info>
      )}
      <Info title="What leaves it">
        <p className="text-[15px]">Apple gets what you type when you search for music.</p>
        <p className="text-[15px]">OpenStreetMap gets your location, rounded to about 1 km, when you ask for nearby gyms.</p>
      </Info>
      <Info title="Who sees a post">
        <p className="text-[15px]">{cloud
            ? 'You choose Everyone or Only me on each climb. Everyone means anybody with a Topout account, except people you’ve blocked.'
            : 'You choose Friends or Only me on each climb. In the demo, nobody else can see either.'}</p>
      </Info>
      <Button kind="danger" onClick={erase}>
        {cloud ? 'Delete my account and data' : 'Delete all my data'}
      </Button>
    </>
  );
}

function Blocked() {
  const { nameOf, find } = useClimbers();
  const { state, dispatch, cloud } = useStore();
  // what they shared and wrote was hidden, so fetch it again
  const unblock = (climberId: string) => {
    dispatch({ type: 'unblock', climberId });
    void cloud?.refresh();
  };
  if (state.blockedIds.length === 0) return <Empty icon="block">You haven’t blocked anyone.</Empty>;
  return state.blockedIds.map((id) => (
    <div key={id} className="flex items-center gap-3">
      <Avatar name={nameOf(id)} photo={find(id)?.photo} />
      <span className="min-w-0 flex-1 truncate text-[15px]">{nameOf(id)}</span>
      <Button aria-label={`Unblock ${nameOf(id)}`} onClick={() => unblock(id)}>
        Unblock
      </Button>
    </div>
  ));
}

function RecentlyDeleted() {
  const { trash } = useStore().state;
  if (trash.length === 0) return <Empty icon="trash">Posts you delete stay here for {TRASH_DAYS} days, in case you want them back.</Empty>;
  return (
    <>
      <p className="text-[13px] text-muted">Posts and their clips are removed for good after {TRASH_DAYS} days. Your log isn’t affected.</p>
      {trash.map((item) => (
        <Deleted key={item.post.id} item={item} />
      ))}
    </>
  );
}

function Deleted({ item: { post, deletedAt } }: { item: DeletedPost }) {
  const { dispatch } = useStore();
  const dialog = useDialog();
  const toast = useToast();
  const now = useNow();
  const src = useVideoSource(post.video);
  const name = climbName(post);
  const forget = () =>
    dialog({
      title: 'Delete this post for good?',
      message: "This can't be undone.",
      choices: [
        { label: 'Delete forever', kind: 'danger', onClick: () => dispatch({ type: 'deleteForever', postId: post.id }) },
        { label: 'Cancel' },
      ],
    });
  return (
    <article aria-label={name} className="flex gap-3 rounded-3xl bg-card p-3">
      <div className="relative flex h-24 w-18 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-raised text-muted">
        {post.video ? <ClipThumb video={post.video} src={src} /> : <Icon name="climb" />}
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        <p className="text-[15px] font-bold">{name}</p>
        <p className="truncate text-[13px] text-muted">{post.caption || 'No caption'}</p>
        <p className="text-[13px] text-muted">{plural(trashDaysLeft(deletedAt, now), 'day')} left</p>
        <div className="mt-auto flex gap-1">
          <button
            type="button"
            aria-label={`Restore ${name}`}
            onClick={() => {
              dispatch({ type: 'restorePost', postId: post.id });
              toast('Post restored');
            }}
            className="min-h-11 pr-3 text-[15px] font-bold text-accent press"
          >
            Restore
          </button>
          <button type="button" aria-label={`Delete ${name} forever`} onClick={forget} className="min-h-11 px-3 text-[15px] font-bold text-danger press">
            Delete
          </button>
        </div>
      </div>
    </article>
  );
}

function Help() {
  return (
    <>
      <Info title="Community rules">
        {RULES.map((rule) => (
          <p key={rule} className="text-[15px]">• {rule}</p>
        ))}
      </Info>
      <Info title="Report something">
        <p className="text-[15px]">Tap ••• on a post or comment to report it or block the climber.</p>
      </Info>
      <Info title="Contact us">
        <p className="text-[15px] select-text">{SUPPORT_READY ? SUPPORT_EMAIL : 'A contact address will be here before Topout is released.'}</p>
      </Info>
    </>
  );
}
