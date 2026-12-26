import { LOOPS } from '../data/media';
import { useClimbers } from '../hooks/useClimbers';
import { useGymName } from '../hooks/useGymName';
import { useNow } from '../hooks/useNow';
import { usePostMenu } from '../hooks/usePostMenu';
import { ME, postDate } from '../lib/logic';
import { useNav } from '../lib/nav';
import { useStore } from '../lib/store';
import type { Post } from '../types';
import { Avatar } from './Avatar';
import { IconButton } from './Button';
import { Card } from './Card';
import { ClimbBadges } from './ClimbBadges';
import { Icon } from './Icon';
import { PostActions, useLike } from './PostActions';
import { VideoClip } from './VideoClip';

/** `autoplay`: this card is in the feed, where clips play by themselves as you scroll. */
export function PostCard({ post, autoplay = false }: { post: Post; autoplay?: boolean }) {
  const { state } = useStore();
  const { find, nameOf: climberName } = useClimbers();
  const nav = useNav();
  const openMenu = usePostMenu();
  const like = useLike(post);
  const now = useNow();
  const mine = post.authorId === ME;
  const author = mine ? (state.profile?.name ?? 'You') : climberName(post.authorId);
  const tagged = (post.taggedIds ?? []).filter((id) => !state.blockedIds.includes(id));
  const username = mine ? state.profile?.username : find(post.authorId)?.username;
  const gymName = useGymName();
  const gym = post.gymId ? gymName(post.gymId) : undefined;
  const { music } = post;
  // clips with music that plays name it on the video instead
  const musicLine =
    music.kind === 'tag'
      ? music.title
      : post.video || music.kind === 'none'
        ? null
        : music.kind === 'loop' ? LOOPS[music.id].title : `${music.title} · ${music.artist}`;

  return (
    <Card>
      <div className="flex items-center gap-2">
        <Avatar name={author} photo={mine ? state.profile?.photo : find(post.authorId)?.photo} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[17px] font-bold">{author}</p>
          <p className="truncate text-[13px] text-muted">
            <span className="tracking-tight">@{username}</span>
            {!post.video && gym && ` · ${gym}`}
            {post.audience === 'me' && ' · Only you'}
          </p>
        </div>
        <IconButton icon="more" label={`Options for ${author}'s post`} onClick={() => openMenu(post)} className="text-muted" />
      </div>

      {post.video ? (
        <VideoClip
          video={post.video}
          music={music}
          active={nav.activeClip === post.id}
          onActivate={() => nav.setActiveClip(post.id)}
          quiet={autoplay}
          watchId={autoplay ? post.id : undefined}
          gym={gym ?? ''}
          like={like}
          // in the feed, short enough that the first caption shows above the floating bar
          height={autoplay ? 'clamp(300px, calc(100dvh - 520px), 400px)' : 400}
        >
          <ClimbBadges post={post} onVideo />
        </VideoClip>
      ) : (
        <ClimbBadges post={post} />
      )}

      <div className="flex flex-col gap-1.5">
        <PostActions post={post} like={like} />
        {post.caption && <p className="text-[15px] leading-snug break-words">{post.caption}</p>}
        {tagged.length > 0 && <p className="text-[13px] text-muted">With {tagged.map(climberName).join(', ')}</p>}
        {musicLine && (
          <p className="flex items-center gap-2 text-[13px] text-muted">
            <Icon name="music" size={16} />
            {musicLine}
          </p>
        )}
        <p className="text-[13px] text-muted">
          <time dateTime={new Date(post.createdAt).toISOString()}>{postDate(post.createdAt, now)}</time>
          {post.attempts > 1 && ` · ${post.attempts} tries`}
        </p>
      </div>
    </Card>
  );
}
