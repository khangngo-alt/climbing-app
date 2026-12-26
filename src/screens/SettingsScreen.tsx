import { useState, type ReactNode } from 'react';

import { Avatar } from '../components/Avatar';
import { Button } from '../components/Button';
import { ClipThumb } from '../components/ClipThumb';
import { useDialog } from '../components/Dialog';
import { Icon, type IconName } from '../components/Icon';
import { OverlayScreen } from '../components/Screen';
import { useToast } from '../components/Toast';
import { DISCORD_URL, RULES, SUPPORT_EMAIL, SUPPORT_READY } from '../data/rules';
import { climberName } from '../data/seed';
import { useNow } from '../hooks/useNow';
import { useVideoSource } from '../hooks/useVideoSource';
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
  const { state, dispatch } = useStore();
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
  const signOut = () =>
    dialog({
      title: 'Are you sure you want to sign out?',
      message: 'Your log, clips and posts stay on this phone.',
      choices: [{ label: 'Sign out', kind: 'danger', onClick: () => dispatch({ type: 'signOut' }) }, { label: 'Cancel' }],
    });

  return (
    <OverlayScreen key="settings" back title="Settings" onClose={nav.close}>
      <button
        type="button"
        aria-label={`Edit profile, ${profile.name}, @${profile.username}`}
        onClick={() => nav.open({ kind: 'editProfile', fromSettings: true })}
        className="flex items-center gap-3.5 rounded-3xl border border-line/70 bg-card p-4 text-left active:opacity-70"
      >
        <Avatar name={profile.name} photo={profile.photo} size={56} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[17px] font-bold">{profile.name}</span>
          <span className="block truncate text-[15px] text-muted">@{profile.username}</span>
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
      <div className="flex flex-col divide-y divide-line/70 rounded-3xl border border-line/70 bg-card px-4">{children}</div>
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
  const { dispatch } = useStore();
  const dialog = useDialog();
  const erase = () =>
    dialog({
      title: 'Delete everything?',
      message: "Your profile, sessions, clips, drafts and posts are erased from this device. This can't be undone.",
      choices: [
        { label: 'Delete everything', kind: 'danger', onClick: () => dispatch({ type: 'reset' }) },
        { label: 'Cancel' },
      ],
    });
  return (
    <>
      <Info title="What stays on this phone">
        <p className="text-[15px]">Everything you add: your profile, email, phone number, log, clips, posts and comments. Topout has no server.</p>
      </Info>
      <Info title="What leaves it">
        <p className="text-[15px]">Apple gets what you type when you search for music.</p>
        <p className="text-[15px]">OpenStreetMap gets your location, rounded to about 1 km, when you ask for nearby gyms.</p>
      </Info>
      <Info title="Who sees a post">
        <p className="text-[15px]">You choose Friends or Only me on each climb. Until there are accounts, nobody else can see either.</p>
      </Info>
      <Button kind="danger" onClick={erase}>
        Delete all my data
      </Button>
    </>
  );
}

function Blocked() {
  const { state, dispatch } = useStore();
  if (state.blockedIds.length === 0) return <Empty icon="block">You haven’t blocked anyone.</Empty>;
  return state.blockedIds.map((id) => (
    <div key={id} className="flex items-center gap-3">
      <Avatar name={climberName(id)} />
      <span className="min-w-0 flex-1 truncate text-[15px]">{climberName(id)}</span>
      <Button aria-label={`Unblock ${climberName(id)}`} onClick={() => dispatch({ type: 'unblock', climberId: id })}>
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
            className="min-h-11 pr-3 text-[15px] font-bold text-accent active:opacity-60"
          >
            Restore
          </button>
          <button type="button" aria-label={`Delete ${name} forever`} onClick={forget} className="min-h-11 px-3 text-[15px] font-bold text-danger active:opacity-60">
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
