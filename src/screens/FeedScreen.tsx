// The front page: climbs from friends, your groups, and room for a gym directory.
import { Button, IconButton } from '../components/Button';
import { Card } from '../components/Card';
import { useDialog } from '../components/Dialog';
import { PostCard } from '../components/PostCard';
import { SegmentedTabs } from '../components/SegmentedTabs';
import { useActivePost } from '../hooks/useActivePost';
import { ME, visiblePosts } from '../lib/logic';
import { useNav, type FeedTab } from '../lib/nav';
import { useStore } from '../lib/store';
import { GroupsPage } from './feed/GroupsPage';

const TABS: { id: FeedTab; label: string }[] = [
  { id: 'friends', label: 'Friends' },
  { id: 'groups', label: 'Groups' },
  { id: 'gyms', label: 'Gyms' },
];

export function FeedScreen() {
  const { feedTab, openFeed } = useNav();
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
                message: 'Fist bumps and comments on your climbs will show up here.',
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

      <SegmentedTabs label="Feed" tabs={TABS} selected={feedTab} onSelect={openFeed}>
        {feedTab === 'friends' && <Friends />}
        {feedTab === 'groups' && <GroupsPage />}
        {feedTab === 'gyms' && (
          <Placeholder title="Local Gym Directory" message="Coming soon: find other climbing gyms near you." />
        )}
      </SegmentedTabs>
    </div>
  );
}

/** Posts from people you've added, plus your own. */
function Friends() {
  const { state } = useStore();
  const { open } = useNav();
  const posts = visiblePosts(state, null).filter((p) => (p.authorId === ME && p.audience !== 'me') || state.friendIds.includes(p.authorId));

  const list = useActivePost(posts.map((p) => p.id).join());

  return (
    <div ref={list} className="flex flex-col gap-3.5">
      <p className="text-[13px] text-muted">Other climbers here are sample data until the app has accounts.</p>
      {posts.length === 0 ? (
        <Card>
          <h2 className="text-[17px] font-bold">Nothing here yet</h2>
          <p className="text-[13px] text-muted">Tap + to film a climb, or add friends to see theirs.</p>
          <Button onClick={() => open({ kind: 'sheet', name: 'friends' })}>Find friends</Button>
        </Card>
      ) : (
        posts.map((post) => <PostCard key={post.id} post={post} autoplay />)
      )}
    </div>
  );
}

function Placeholder({ title, message }: { title: string; message: string }) {
  return (
    <div className="flex flex-col items-center gap-1.5 px-6 py-20 text-center">
      <h2 className="text-[17px] font-bold">{title}</h2>
      <p className="text-[15px] text-muted">{message}</p>
    </div>
  );
}
