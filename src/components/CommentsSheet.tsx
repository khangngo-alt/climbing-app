import { useState, type FormEvent } from 'react';

import { useClimbers } from '../hooks/useClimbers';
import { useNow } from '../hooks/useNow';
import { isObjectionable, makeId, ME, timeAgo } from '../lib/logic';
import { useNav } from '../lib/nav';
import { useStore } from '../lib/store';
import { Avatar } from './Avatar';
import { IconButton } from './Button';
import { useDialog } from './Dialog';
import { DragSheet } from './DragSheet';
import { Icon } from './Icon';

const MAX_LENGTH = 200;
const EMOJI = ['❤️', '🙌', '🔥', '👏', '😢', '😍', '😮', '😂'];

/** A drawer over the feed with everyone's comments on a post. */
export function CommentsSheet({ postId }: { postId: string }) {
  const { state, dispatch, cloud } = useStore();
  const { find, nameOf: climberName } = useClimbers();
  const nav = useNav();
  const dialog = useDialog();
  const [draft, setDraft] = useState('');
  const now = useNow();
  const post = state.posts.find((p) => p.id === postId);
  if (!post) return null;
  const comments = post.comments.filter((c) => !state.blockedIds.includes(c.authorId));

  const send = (event: FormEvent) => {
    event.preventDefault();
    const value = draft.trim();
    if (!value) return;
    if (isObjectionable(value)) {
      return dialog({ title: 'Check your wording', message: "That doesn't fit the community rules.", choices: [{ label: 'Edit' }] });
    }
    dispatch({ type: 'addComment', postId, comment: { id: makeId(), authorId: ME, text: value, at: Date.now() } });
    setDraft('');
  };

  const remove = (commentId: string) => dispatch({ type: 'deleteComment', postId, commentId });
  const author = post.authorId === ME ? null : climberName(post.authorId).split(' ')[0];

  return (
    <DragSheet
      title={comments.length > 0 ? `Comments (${comments.length})` : 'Comments'}
      onClose={nav.close}
      footer={
        <>
          <div role="group" aria-label="Quick emoji" className="flex justify-between px-2 pt-1.5">
            {EMOJI.map((e) => (
              <button
                key={e}
                type="button"
                aria-label={`Add ${e}`}
                onClick={() => setDraft((text) => (text.length + e.length <= MAX_LENGTH ? text + e : text))}
                className="flex h-11 min-w-0 flex-1 items-center justify-center text-[25px] active:scale-90"
              >
                {e}
              </button>
            ))}
          </div>
          <form onSubmit={send} className="flex items-center gap-2.5 px-4 pt-1">
            <Avatar name={state.profile?.name ?? 'You'} photo={state.profile?.photo} />
            <div className="flex min-h-12 min-w-0 flex-1 items-center rounded-full border border-line bg-raised/70 pr-1 pl-4">
              <input
                className="min-h-11 min-w-0 flex-1 bg-transparent text-base outline-none"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={author ? `Add a comment for ${author}…` : 'Add a comment…'}
                maxLength={MAX_LENGTH}
                enterKeyHint="send"
                aria-label="Comment"
              />
              {draft.trim() && (
                <button type="submit" className="min-h-11 rounded-full px-3 text-[15px] font-bold text-accent active:opacity-60">
                  Send
                </button>
              )}
            </div>
          </form>
        </>
      }
    >
      {comments.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-muted">
          <Icon name="comment" size={30} />
          <p className="text-[15px]">No comments yet. Be the first.</p>
        </div>
      ) : (
        <ul className="flex flex-col gap-4 py-4 pr-1.5 pl-4">
          {comments.map((c) => {
            const mine = c.authorId === ME;
            const name = mine ? (state.profile?.name ?? 'You') : climberName(c.authorId);
            const likes = (c.likes ?? []).filter((id) => !state.blockedIds.includes(id));
            const liked = likes.includes(ME);
            const openMenu = () =>
              dialog({
                title: mine ? 'Your comment' : `Comment by ${name}`,
                choices: mine
                  ? [{ label: 'Delete comment', kind: 'danger', onClick: () => remove(c.id) }, { label: 'Cancel' }]
                  : [
                      { label: 'Report and hide', kind: 'danger', onClick: () => remove(c.id) },
                      { label: `Block ${name}`, kind: 'danger', onClick: () => dispatch({ type: 'block', climberId: c.authorId }) },
                      { label: 'Cancel' },
                    ],
              });
            return (
              <li key={c.id} className="flex items-start gap-3">
                <Avatar name={name} photo={mine ? state.profile?.photo : find(c.authorId)?.photo} />
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] text-muted">
                    <span className="font-bold text-chalk">{name}</span> · {timeAgo(c.at, now)}
                  </p>
                  <p className="text-[15px] leading-snug break-words">{c.text}</p>
                </div>
                <IconButton icon="more" label={`Options for comment by ${name}`} onClick={openMenu} className="-mr-2 text-muted" />
                {/* accounts have no table for these, so nobody else would see them */}
                {!cloud && (
                  <button
                    type="button"
                    aria-label={`Like comment by ${name}`}
                    aria-pressed={liked}
                    onClick={() => dispatch({ type: 'toggleCommentLike', postId, commentId: c.id })}
                    className={`flex size-11 shrink-0 flex-col items-center justify-center active:opacity-60 ${liked ? 'text-danger' : 'text-muted'}`}
                  >
                    <Icon name="like" size={18} filled={liked} />
                    {likes.length > 0 && <span className="text-[12px] tabular-nums">{likes.length}</span>}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </DragSheet>
  );
}
