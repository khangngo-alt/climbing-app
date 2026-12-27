import { useDialog, useMenu } from '../components/Dialog';
import { useToast } from '../components/Toast';
import { ME, TRASH_DAYS } from '../lib/logic';
import { useNav } from '../lib/nav';
import { useStore } from '../lib/store';
import type { Post } from '../types';
import { useClimbers } from './useClimbers';

/** Opens a post's menu over its ··· button: edit, pin or delete your own; message, report or block for anyone else's. */
export function usePostMenu(): (post: Post, button: HTMLElement, onDeleted?: () => void) => void {
  const { state, dispatch, cloud } = useStore();
  const { nameOf } = useClimbers();
  const nav = useNav();
  const dialog = useDialog();
  const openMenu = useMenu();
  const toast = useToast();

  return (post, button, onDeleted) => {
    const mine = post.authorId === ME;
    const author = mine ? (state.profile?.name ?? 'You') : nameOf(post.authorId);

    const edit = () => {
      const { grade, color, attempts, sent, styles, caption, taggedIds, audience, gymId, music, video } = post;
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
      onDeleted?.();
    };

    const pinned = post.pinnedAt !== undefined;
    const pin = () => {
      dispatch({ type: 'pinPost', postId: post.id, at: pinned ? null : Date.now() });
      toast(pinned ? 'Unpinned from your profile' : 'Pinned to the top of your profile');
    };

    const report = () => {
      dispatch({ type: 'report', postId: post.id });
      dialog({
        title: 'Post hidden',
        message: cloud ? 'Thanks. The report went to the people who run Topout.' : 'In the demo, the report stays on your phone.',
        choices: [{ label: 'OK' }],
      });
    };

    openMenu({
      label: mine ? 'Your post' : `${author}'s post`,
      button,
      items: mine
        ? [
            { label: 'Edit', icon: 'edit', onClick: edit },
            { label: pinned ? 'Unpin from profile' : 'Pin to profile', icon: 'pushpin', onClick: pin },
            { label: 'Delete', icon: 'trash', danger: true, onClick: remove },
          ]
        : [
            { label: `Message ${author}`, icon: 'comment', onClick: () => nav.open({ kind: 'chat', withId: post.authorId }) },
            { label: 'Report', icon: 'flag', danger: true, onClick: report },
            { label: `Block ${author}`, icon: 'block', danger: true, onClick: () => dispatch({ type: 'block', climberId: post.authorId }) },
          ],
    });
  };
}
