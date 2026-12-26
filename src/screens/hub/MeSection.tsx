import { PostCard } from '../../components/PostCard';
import { ME } from '../../lib/logic';
import { useStore } from '../../lib/store';

export function MeSection() {
  const { state } = useStore();
  const mine = state.posts.filter((p) => p.authorId === ME).sort((a, b) => b.createdAt - a.createdAt);
  return (
    <>
      <h2 className="text-[17px] font-bold">Your posts</h2>
      {mine.length === 0 ? (
        <p className="text-[13px] text-muted">Nothing shared yet.</p>
      ) : (
        mine.map((p) => <PostCard key={p.id} post={p} />)
      )}
    </>
  );
}
