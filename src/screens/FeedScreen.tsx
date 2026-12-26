import { Card } from '../components/Card';
import { Chip } from '../components/Chip';
import { PostCard } from '../components/PostCard';
import { Screen } from '../components/Screen';
import { visiblePosts } from '../lib/logic';
import { useNav } from '../lib/nav';
import { useStore } from '../lib/store';

export function FeedScreen() {
  const { state } = useStore();
  const { feedScope, setFeedScope } = useNav();
  const posts = visiblePosts(state, feedScope === 'gym' ? (state.profile?.gymId ?? null) : null);

  return (
    <Screen title="Feed">
      <div className="flex gap-2">
        <Chip label="My gym" selected={feedScope === 'gym'} onClick={() => setFeedScope('gym')} />
        <Chip label="All gyms" selected={feedScope === 'all'} onClick={() => setFeedScope('all')} />
      </div>
      <p className="text-[13px] text-muted">Other climbers here are sample data until the app has accounts.</p>
      {posts.length === 0 ? (
        <Card>
          <h2 className="text-[17px] font-bold">Nothing here yet</h2>
          <p className="text-[13px] text-muted">Start a session on the Climb tab and share your first clip.</p>
        </Card>
      ) : (
        posts.map((post) => <PostCard key={post.id} post={post} />)
      )}
    </Screen>
  );
}
