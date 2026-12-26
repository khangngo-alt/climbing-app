import { useState } from 'react';

import { LOOPS } from '../data/media';
import { useClimbers } from '../hooks/useClimbers';
import { useGymName } from '../hooks/useGymName';
import { useNow } from '../hooks/useNow';
import { likedBy, ME, plural, postDate, TRASH_DAYS } from '../lib/logic';
import { useNav } from '../lib/nav';
import { useStore } from '../lib/store';
import type { Post } from '../types';
import { Avatar } from './Avatar';
import { IconButton } from './Button';
import { Card } from './Card';
import { ClimbBadges } from './ClimbBadges';
import { useDialog } from './Dialog';
import { Icon } from './Icon';
import { useToast } from './Toast';
import { VideoClip } from './VideoClip';

/** `autoplay`: this card is in the feed, where clips play by themselves as you scroll. */
export function PostCard({ post, autoplay = false }: { post: Post; autoplay?: boolean }) {
  const { state, dispatch, cloud } = useStore();
  const { find, nameOf: climberName } = useClimbers();
  const nav = useNav();
  const dialog = useDialog();
  const toast = useToast();
  const [tapped, setTapped] = useState(false);
  const now = useNow();
  const mine = post.authorId === ME;
  const author = mine ? (state.profile?.name ?? 'You') : climberName(post.authorId);
  const tagged = (post.taggedIds ?? []).filter((id) => !state.blockedIds.includes(id));
  const username = mine ? state.profile?.username : find(post.authorId)?.username;
  const gymName = useGymName();
  const gym = post.gymId ? gymName(post.gymId) : undefined;
  const liked = post.bumps.includes(ME);
  const likes = likedBy(post, state);
  const comments = post.comments.filter((c) => !state.blockedIds.includes(c.authorId)).length;
  const { music } = post;
  // clips with music that plays name it on the video instead
  const musicLine =
    music.kind === 'tag'
      ? music.title
      : post.video || music.kind === 'none'
        ? null
        : music.kind === 'loop' ? LOOPS[music.id].title : `${music.title} · ${music.artist}`;

  const edit = () => {
    const { grade, color, attempts, sent, styles, caption, taggedIds, audience, gymId, video } = post;
    nav.open({
      kind: 'details',
      draft: {
        ...{ grade, color, attempts, sent, styles, caption, taggedIds, audience, gymId, music },
        clip: video && { kind: 'ref', video },
        postId: post.id,
        logged: true,
      },
    });
  };

  const remove = () => {
    dispatch({ type: 'deletePost', postId: post.id, at: Date.now() });
    toast(`Moved to Recently Deleted for ${TRASH_DAYS} days`);
  };

  const openMenu = () =>
    dialog({
      title: mine ? 'Your post' : `${author}'s post`,
      choices: mine
        ? [
            { label: 'Edit post', kind: 'primary', onClick: edit },
            { label: 'Delete post', kind: 'danger', onClick: remove },
            { label: 'Cancel' },
          ]
        : [
            {
              label: 'Report post',
              kind: 'danger',
              onClick: () => {
                dispatch({ type: 'report', postId: post.id });
                dialog({
                  title: 'Post hidden',
                  message: cloud ? 'Thanks. The report went to the people who run Topout.' : 'In the demo, the report stays on your phone.',
                  choices: [{ label: 'OK' }],
                });
              },
            },
            { label: `Block ${author}`, kind: 'danger', onClick: () => dispatch({ type: 'block', climberId: post.authorId }) },
            { label: 'Cancel' },
          ],
    });

  return (
    <Card>
      <div className="flex items-center gap-2">
        <Avatar name={author} photo={mine ? state.profile?.photo : find(post.authorId)?.photo} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[17px] font-bold">{author}</p>
          <p className="truncate text-[13px] text-muted">
            @{username}
            {!post.video && gym && ` · ${gym}`}
            {post.audience === 'me' && ' · Only you'}
          </p>
        </div>
        <IconButton icon="more" label={`Options for ${author}'s post`} onClick={openMenu} className="text-muted" />
      </div>

      {post.video ? (
        <VideoClip
          video={post.video}
          music={music}
          active={nav.activeClip === post.id}
          onActivate={() => nav.setActiveClip(post.id)}
          quiet={autoplay}
          watchId={autoplay ? post.id : undefined}
          gym={gym}
          // in the feed, short enough that the first caption shows above the floating bar
          height={autoplay ? 'clamp(300px, calc(100dvh - 520px), 400px)' : 400}
        >
          <ClimbBadges post={post} onVideo />
        </VideoClip>
      ) : (
        <ClimbBadges post={post} />
      )}

      <div className="flex flex-col gap-1.5">
        <div className="-mx-2.5 flex">
          <button
            type="button"
            aria-label="Like"
            aria-pressed={liked}
            onClick={() => {
              setTapped(true);
              dispatch({ type: 'toggleBump', postId: post.id });
            }}
            className={`flex size-11 items-center justify-center active:opacity-60 ${liked ? 'text-danger' : 'text-chalk'}`}
          >
            {/* only pops when you tap it, not when an already liked post appears */}
            <span className={liked && tapped ? 'animate-pop motion-reduce:animate-none' : ''}>
              <Icon name="like" size={25} filled={liked} />
            </span>
          </button>
          <button
            type="button"
            aria-label={`Comments, ${comments}`}
            onClick={() => nav.open({ kind: 'comments', postId: post.id })}
            className="flex min-h-11 min-w-11 items-center justify-center gap-1.5 px-2.5 text-[15px] active:opacity-60"
          >
            <Icon name="comment" size={24} />
            {comments > 0 && comments}
          </button>
          <button
            type="button"
            aria-label="Share"
            onClick={() => toast('Share to iMessage / Instagram — Coming Soon')}
            className="flex size-11 items-center justify-center active:opacity-60"
          >
            <Icon name="send" size={23} />
          </button>
        </div>

        <p className={`text-[14px] ${likes ? 'font-semibold' : 'text-muted'}`}>
          {likes
            ? `Liked by ${likes.id === ME ? 'you' : climberName(likes.id)}${likes.others > 0 ? ` and ${plural(likes.others, 'other')}` : ''}`
            : 'Be the first to like this'}
        </p>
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
