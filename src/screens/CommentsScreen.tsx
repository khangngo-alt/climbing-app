import { useState, type FormEvent } from 'react';

import { Avatar } from '../components/Avatar';
import { Button } from '../components/Button';
import { useDialog } from '../components/Dialog';
import { OverlayScreen } from '../components/Screen';
import { climberName } from '../data/seed';
import { useNow } from '../hooks/useNow';
import { isObjectionable, makeId, ME, timeAgo } from '../lib/logic';
import { useNav } from '../lib/nav';
import { useStore } from '../lib/store';

export function CommentsScreen({ postId }: { postId: string }) {
  const { state, dispatch } = useStore();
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

  return (
    <OverlayScreen
      title="Comments"
      onClose={nav.close}
      footer={
        <form onSubmit={send} className="flex gap-2">
          <input
            className="min-h-11 min-w-0 flex-1 rounded-lg bg-raised px-3 text-base"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Cheer them on"
            maxLength={200}
            enterKeyHint="send"
            aria-label="Comment"
          />
          <Button type="submit" kind="primary" disabled={!draft.trim()}>
            Send
          </Button>
        </form>
      }
    >
      {comments.length === 0 && <p className="text-[13px] text-muted">No comments yet. Be the first.</p>}
      {comments.map((c) => {
        const mine = c.authorId === ME;
        const name = mine ? (state.profile?.name ?? 'You') : climberName(c.authorId);
        const act = () =>
          mine
            ? remove(c.id)
            : dialog({
                title: `Comment by ${name}`,
                choices: [
                  { label: 'Report and hide', kind: 'danger', onClick: () => remove(c.id) },
                  { label: `Block ${name}`, kind: 'danger', onClick: () => dispatch({ type: 'block', climberId: c.authorId }) },
                  { label: 'Cancel' },
                ],
              });
        return (
          <div key={c.id} className="flex items-center gap-2">
            <Avatar name={name} size={30} />
            <div className="min-w-0 flex-1">
              <p className="text-[13px] text-muted">
                {name} · {timeAgo(c.at, now)}
              </p>
              <p className="text-[15px] break-words">{c.text}</p>
            </div>
            <Button kind="ghost" aria-label={`${mine ? 'Delete' : 'Report'} comment by ${name}`} onClick={act}>
              {mine ? 'Delete' : 'Report'}
            </Button>
          </div>
        );
      })}
    </OverlayScreen>
  );
}
