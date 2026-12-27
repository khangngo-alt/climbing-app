import { usePostMenu } from '../hooks/usePostMenu';
import { ME } from '../lib/logic';
import { useNav } from '../lib/nav';
import type { Post } from '../types';
import { IconButton } from './Button';
import { HoldGlow } from './ClimbGrid';
import { PostActions, useLike } from './PostActions';
import { ClipFooter, ClipHeader, PostWords, songAt, useAuthor } from './PostParts';
import { VideoClip } from './VideoClip';

/** A post in the feed: the clip edge to edge with everything about the climb on it, and people's words below. */
export function PostCard({ post }: { post: Post }) {
  const nav = useNav();
  const openMenu = usePostMenu();
  const like = useLike(post);
  const { name } = useAuthor(post.authorId);
  const mine = post.authorId === ME;
  const { music, video } = post;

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
            musicAt={songAt(mine)}
            like={like}
            // short enough that the first caption shows above the floating bar
            height="clamp(340px, calc(100dvh - 390px), 600px)"
          >
            <ClipFooter climb={post} />
          </VideoClip>
        ) : (
          <div className="relative h-60">
            <HoldGlow color={post.color} />
            <ClipFooter climb={post} />
          </div>
        )}
        <ClipHeader authorId={post.authorId} music={music} hasClip={video !== undefined} audience={mine ? (post.audience ?? 'friends') : undefined}>
          <IconButton icon="more" label={`Options for ${name}'s post`} onClick={(e) => openMenu(post, e.currentTarget)} className="pointer-events-auto text-white" />
        </ClipHeader>
      </div>

      <div className="flex flex-col gap-1 px-4 pt-1.5">
        <PostActions post={post} like={like} />
        <PostWords authorId={post.authorId} caption={post.caption} taggedIds={post.taggedIds} at={post.createdAt} />
      </div>
    </article>
  );
}
