import { useClimbers } from '../hooks/useClimbers';
import { useNow } from '../hooks/useNow';
import { usePostMenu } from '../hooks/usePostMenu';
import { ME, postDate } from '../lib/logic';
import { isPlayable } from '../lib/musicService';
import { useNav } from '../lib/nav';
import { useStore } from '../lib/store';
import type { Post } from '../types';
import { Avatar } from './Avatar';
import { IconButton } from './Button';
import { HoldGlow } from './ClimbGrid';
import { ClimbSummary } from './ClimbSummary';
import { MusicLine } from './MusicLine';
import { PostActions, useLike } from './PostActions';
import { VideoClip } from './VideoClip';

/** A post in the feed: the clip edge to edge with everything about the climb on it, and people's words below. */
export function PostCard({ post }: { post: Post }) {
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
  const { music, video } = post;
  const handle = <span className="tracking-tight text-white/60">@{username}</span>;
  // the player writes this line itself, because it knows whether the song is playing
  const playerNamesSong = video !== undefined && isPlayable(music);

  const summary = (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 bg-linear-to-t from-black/90 via-black/60 to-transparent pt-20 pr-14 pb-4 pl-4">
      <ClimbSummary climb={post} />
    </div>
  );

  return (
    <article>
      <div className="relative overflow-hidden rounded-3xl bg-black">
        {video ? (
          <VideoClip
            video={video}
            music={music}
            active={nav.activeClip === post.id}
            onActivate={() => nav.setActiveClip(post.id)}
            quiet
            watchId={post.id}
            // under the name; lines up with the header below
            musicAt="top-[34px] left-[68px] right-14"
            like={like}
            // short enough that the first caption shows above the floating bar
            height="clamp(340px, calc(100dvh - 390px), 540px)"
          >
            {summary}
          </VideoClip>
        ) : (
          <div className="relative h-60">
            <HoldGlow color={post.color} />
            {summary}
          </div>
        )}

        <header className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-start gap-3 bg-linear-to-b from-black/85 via-black/55 to-transparent pt-3 pr-1 pb-10 pl-4 text-white">
          <Avatar name={author} photo={mine ? state.profile?.photo : find(post.authorId)?.photo} size={40} />
          <div className="min-w-0 flex-1">
            <p className="flex h-5.5 items-baseline gap-1.5 text-[17px] leading-5.5 font-semibold">
              <span className="truncate">{author}</span>
              {music.kind !== 'none' && <span className="max-w-1/2 shrink-0 truncate text-[13px] font-normal">{handle}</span>}
            </p>
            {music.kind === 'none' ? <p className="truncate text-[14px] leading-5">{handle}</p> : !playerNamesSong && <MusicLine music={music} />}
          </div>
          <IconButton icon="more" label={`Options for ${author}'s post`} onClick={() => openMenu(post)} className="pointer-events-auto text-white" />
        </header>
      </div>

      <div className="flex flex-col gap-1 px-4 pt-1.5">
        <PostActions post={post} like={like} />
        {post.caption && (
          <p className="text-[15px] leading-snug break-words">
            <span className="mr-1.5 font-semibold">{author}</span>
            <span className="text-chalk/75">{post.caption}</span>
          </p>
        )}
        {tagged.length > 0 && <p className="text-[13px] text-muted">With {tagged.map(climberName).join(', ')}</p>}
        <p className="text-[13px] text-muted">
          <time dateTime={new Date(post.createdAt).toISOString()}>{postDate(post.createdAt, now)}</time>
        </p>
      </div>
    </article>
  );
}
