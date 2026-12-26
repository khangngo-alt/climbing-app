import { useState } from 'react';

import { useClimbers } from '../hooks/useClimbers';
import { likedBy, ME, plural } from '../lib/logic';
import { useNav } from '../lib/nav';
import { useStore } from '../lib/store';
import type { Post } from '../types';
import { Icon } from './Icon';
import { useToast } from './Toast';

export type Like = { liked: boolean; tapped: boolean; toggle: () => void };

/** Your like on a post. `tapped`: you've changed it here, so the heart may pop. */
export function useLike(post: Post | undefined): Like {
  const { dispatch } = useStore();
  const [tapped, setTapped] = useState(false);
  return {
    liked: post?.bumps.includes(ME) ?? false,
    tapped,
    toggle: () => {
      if (!post) return;
      setTapped(true);
      dispatch({ type: 'toggleBump', postId: post.id });
    },
  };
}

/** Like, comment and share, and who liked it. */
export function PostActions({ post, like: { liked, tapped, toggle } }: { post: Post; like: Like }) {
  const { state } = useStore();
  const { nameOf: climberName } = useClimbers();
  const nav = useNav();
  const toast = useToast();
  const likes = likedBy(post, state);
  const comments = post.comments.filter((c) => !state.blockedIds.includes(c.authorId)).length;
  return (
    <>
      <div className="-mx-2.5 flex">
        <button
          type="button"
          aria-label="Like"
          aria-pressed={liked}
          onClick={toggle}
          className={`flex min-h-11 min-w-11 items-center justify-center gap-1.5 px-2.5 text-[15px] press ${liked ? 'text-danger' : 'text-chalk'}`}
        >
          {/* only pops when you tap it, not when an already liked post appears */}
          <span className={liked && tapped ? 'animate-pop motion-reduce:animate-none' : ''}>
            <Icon name="like" size={25} filled={liked} />
          </span>
          {likes && <span className="stat">{likes.others + 1}</span>}
        </button>
        <button
          type="button"
          aria-label={`Comments, ${comments}`}
          onClick={() => nav.open({ kind: 'comments', postId: post.id })}
          className="flex min-h-11 min-w-11 items-center justify-center gap-1.5 px-2.5 text-[15px] press"
        >
          <Icon name="comment" size={24} />
          {comments > 0 && <span className="stat">{comments}</span>}
        </button>
        <button
          type="button"
          aria-label="Share"
          onClick={() => toast('Share to iMessage / Instagram — Coming Soon')}
          className="ml-auto flex size-11 items-center justify-center press"
        >
          <Icon name="send" size={23} />
        </button>
      </div>

      {likes && (
        <p className="text-[14px] font-semibold">
          Liked by {likes.id === ME ? 'you' : climberName(likes.id)}
          {likes.others > 0 && ` and ${plural(likes.others, 'other')}`}
        </p>
      )}
    </>
  );
}
