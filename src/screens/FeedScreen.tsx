// The front page: climbs from friends, your groups, and gyms near you.
import { Button, IconButton } from '../components/Button';
import { Card } from '../components/Card';
import { useDialog } from '../components/Dialog';
import { HomeGym } from '../components/HomeGym';
import { PostCard } from '../components/PostCard';
import { SegmentedTabs } from '../components/SegmentedTabs';
import { FeedSkeleton } from '../components/Skeleton';
import { useActivePost } from '../hooks/useActivePost';
import { ME, visiblePosts } from '../lib/logic';
import { useNav, type FeedTab } from '../lib/nav';
import { useStore } from '../lib/store';
import { GroupsPage } from './feed/GroupsPage';

const tabs = (everyone: boolean): { id: FeedTab; label: string }[] => [
  { id: 'friends', label: everyone ? 'For You' : 'Friends' },
  { id: 'groups', label: 'Groups' },
  { id: 'gyms', label: 'Gyms' },
];

export function FeedScreen() {
  const { feedTab, openFeed } = useNav();
  const { cloud } = useStore();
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
          <IconButton
            icon="send"
            label="Messages"
            onClick={() =>
              dialog({
                title: 'Messages coming soon',
                message: 'You’ll be able to swap beta with friends here.',
                choices: [{ label: 'OK' }],
              })
            }
          />
        </div>
      </header>

      <SegmentedTabs label="Feed" tabs={tabs(cloud !== null)} selected={feedTab} onSelect={openFeed}>
        {feedTab === 'friends' && <Friends />}
        {feedTab === 'groups' && <GroupsPage />}
        {feedTab === 'gyms' && <HomeGym />}
      </SegmentedTabs>
    </div>
  );
}

/** With an account, everyone's shared posts. In the demo, those of people you've added. Your own either way. */
function Friends() {
  const { state, cloud } = useStore();
  const { open } = useNav();
  const posts = visiblePosts(state, null).filter((p) => (p.authorId === ME ? p.audience !== 'me' : cloud !== null || state.friendIds.includes(p.authorId)));

  const list = useActivePost(posts.map((p) => p.id).join());

  return (
    <div ref={list} className={posts.length > 0 ? '-mx-4 flex flex-col gap-7' : 'flex flex-col gap-3.5'}>
      {posts.length === 0 && cloud?.status === 'loading' ? (
        <FeedSkeleton />
      ) : posts.length === 0 ? (
        <Card>
          <h2 className="text-[17px] font-bold">Nothing here yet</h2>
          <p className="text-[13px] text-muted">{cloud ? 'Tap + to film a climb and be the first to share one.' : 'Tap + to film your first climb. It shows up here.'}</p>
          {/* the demo's sample climbers have nothing to show */}
          {cloud && <Button onClick={() => open({ kind: 'sheet', name: 'friends' })}>Find friends</Button>}
        </Card>
      ) : (
        posts.map((post) => <PostCard key={post.id} post={post} />)
      )}
    </div>
  );
}
