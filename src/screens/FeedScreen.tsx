// The front page: climbs from friends, your groups, and your gym.
import type { ReactNode } from 'react';

import { Button, IconButton } from '../components/Button';
import { Card } from '../components/Card';
import { useDialog } from '../components/Dialog';
import { HomeGym } from '../components/HomeGym';
import { PostCard } from '../components/PostCard';
import { SegmentedTabs } from '../components/SegmentedTabs';
import { FeedSkeleton } from '../components/Skeleton';
import { useActivePost } from '../hooks/useActivePost';
import { useClimbers } from '../hooks/useClimbers';
import { chatList, gymPosts, ME, visiblePosts } from '../lib/logic';
import { useNav, type FeedTab } from '../lib/nav';
import { useStore } from '../lib/store';
import type { Post } from '../types';
import { GroupsPage } from './feed/GroupsPage';

const tabs = (everyone: boolean): { id: FeedTab; label: string }[] => [
  { id: 'friends', label: everyone ? 'For You' : 'Friends' },
  { id: 'groups', label: 'Groups' },
  { id: 'gyms', label: 'Gyms' },
];

export function FeedScreen() {
  const { feedTab, openFeed, open } = useNav();
  const { state, cloud } = useStore();
  const unread = chatList(state).filter((c) => c.unread > 0).length;
  const dialog = useDialog();

  return (
    <div className="flex h-full flex-col pt-safe">
      <header className="flex items-center justify-between pt-1.5 pr-2 pb-2 pl-4">
        <h1 className="text-[30px] leading-none font-black tracking-tighter italic">Topout</h1>
        <div className="flex">
          <IconButton
            icon="bell"
            label="Notifications"
            onClick={() =>
              dialog({
                title: 'No new notifications',
                message: 'Likes and comments on your climbs will show up here.',
                choices: [{ label: 'OK' }],
              })
            }
          />
          <div className="relative">
            <IconButton icon="send" label={unread > 0 ? `Messages, ${unread} unread` : 'Messages'} onClick={() => open({ kind: 'messages' })} />
            {unread > 0 && (
              <span aria-hidden="true" className="pointer-events-none absolute top-0.5 right-0 flex h-5 min-w-5 items-center justify-center rounded-full bg-accent px-1 text-[12px] font-bold text-on-accent tabular-nums">
                {unread}
              </span>
            )}
          </div>
        </div>
      </header>

      <SegmentedTabs label="Feed" tabs={tabs(cloud !== null)} selected={feedTab} onSelect={openFeed}>
        {feedTab === 'friends' && <Friends />}
        {feedTab === 'groups' && <GroupsPage />}
        {feedTab === 'gyms' && <Gyms />}
      </SegmentedTabs>
    </div>
  );
}

/** With an account, the newest shared posts from everyone. In the demo, those of people you've added. Your own either way. */
function Friends() {
  const { state, cloud } = useStore();
  const { open } = useNav();
  const posts = visiblePosts(state, null).filter((p) =>
    p.authorId === ME ? p.audience !== 'me' : cloud ? !state.notInFeed.includes(p.id) : state.friendIds.includes(p.authorId),
  );
  return (
    <PostList posts={posts}>
      <Card>
        <h2 className="text-[17px] font-bold">Nothing here yet</h2>
        <p className="text-[13px] text-muted">{cloud ? 'Tap + to film a climb and be the first to share one.' : 'Tap + to film your first climb. It shows up here.'}</p>
        {/* the demo's sample climbers have nothing to show */}
        {cloud && <Button onClick={() => open({ kind: 'sheet', name: 'friends' })}>Find friends</Button>}
      </Card>
    </PostList>
  );
}

/** Your home gym, and what people climb there. */
function Gyms() {
  const { state, cloud } = useStore();
  const { climbers } = useClimbers();
  const chosen = state.profile!.gymId !== '';
  return (
    <>
      <HomeGym />
      {chosen && (
        <PostList posts={cloud?.changingGym ? [] : gymPosts(state, climbers)} loading={cloud?.changingGym}>
          <p className="px-6 py-10 text-center text-[15px] text-muted">No climbs from here yet. Be the first to share one.</p>
        </PostList>
      )}
    </>
  );
}

/** Posts edge to edge; whichever is most on screen plays. `children` shows when there are none. */
function PostList({ posts, loading = false, children }: { posts: Post[]; loading?: boolean; children: ReactNode }) {
  const { cloud } = useStore();
  const list = useActivePost(posts.map((p) => p.id).join());
  return (
    <div ref={list} className={posts.length > 0 ? '-mx-4 flex flex-col gap-7' : 'flex flex-col gap-3.5'}>
      {posts.length > 0 ? posts.map((post) => <PostCard key={post.id} post={post} />) : loading || cloud?.status === 'loading' ? <FeedSkeleton /> : children}
    </div>
  );
}
