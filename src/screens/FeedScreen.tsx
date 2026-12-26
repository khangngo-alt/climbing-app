// The front page: climbs from your crew, with room for groups and a gym directory.
import { IconButton } from '../components/Button';
import { Card } from '../components/Card';
import { useDialog } from '../components/Dialog';
import { PostCard } from '../components/PostCard';
import { SegmentedTabs } from '../components/SegmentedTabs';
import { useActivePost } from '../hooks/useActivePost';
import { ME, visiblePosts } from '../lib/logic';
import { useNav, type FeedTab } from '../lib/nav';
import { useStore } from '../lib/store';

const TABS: { id: FeedTab; label: string }[] = [
  { id: 'friends', label: 'Friends' },
  { id: 'groups', label: 'Groups' },
  { id: 'gyms', label: 'Gyms' },
];

export function FeedScreen() {
  const { feedTab, openFeed } = useNav();
  const dialog = useDialog();

  return (
    <div className="flex h-full flex-col pt-[env(safe-area-inset-top)]">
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
        {feedTab === 'groups' && (
          <Placeholder title="No groups yet" message="Climbs from your groups and shared sessions will show up here." />
        )}
        {feedTab === 'gyms' && (
          <Placeholder title="Local Gym Directory" message="Coming soon: find other climbing gyms near you." />
        )}
      </SegmentedTabs>
    </div>
  );
}

/** Until there's a real friends list: everyone at your home gym, plus your own posts from anywhere. */
function Friends() {
  const { state } = useStore();
  const posts = visiblePosts(state, null).filter((p) => p.authorId === ME || p.gymId === state.profile?.gymId);

  const list = useActivePost(posts.map((p) => p.id).join());

  return (
    <div ref={list} className="flex flex-col gap-3.5">
      <p className="text-[13px] text-muted">Other climbers here are sample data until the app has accounts.</p>
      {posts.length === 0 ? (
        <Card>
          <h2 className="text-[17px] font-bold">Nothing here yet</h2>
          <p className="text-[13px] text-muted">Tap + to film a climb and share your first clip.</p>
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
