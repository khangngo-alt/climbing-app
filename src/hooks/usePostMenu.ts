import { useDialog } from '../components/Dialog';
import { useToast } from '../components/Toast';
import { ME, TRASH_DAYS } from '../lib/logic';
import { useNav } from '../lib/nav';
import { useStore } from '../lib/store';
import type { Post } from '../types';
import { useClimbers } from './useClimbers';

/** Opens a post's ··· menu: edit or delete your own, report or block for anyone else's. */
export function usePostMenu(): (post: Post, onDeleted?: () => void) => void {
  const { state, dispatch, cloud } = useStore();
  const { nameOf } = useClimbers();
  const nav = useNav();
  const dialog = useDialog();
  const toast = useToast();

  return (post, onDeleted) => {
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

    const report = () => {
      dispatch({ type: 'report', postId: post.id });
      dialog({
        title: 'Post hidden',
        message: cloud ? 'Thanks. The report went to the people who run Topout.' : 'In the demo, the report stays on your phone.',
        choices: [{ label: 'OK' }],
      });
    };

    dialog({
      title: mine ? 'Your post' : `${author}'s post`,
      choices: mine
        ? [
            { label: 'Edit post', kind: 'primary', onClick: edit },
            { label: 'Delete post', kind: 'danger', onClick: remove },
            { label: 'Cancel' },
          ]
        : [
            { label: 'Report post', kind: 'danger', onClick: report },
            { label: `Block ${author}`, kind: 'danger', onClick: () => dispatch({ type: 'block', climberId: post.authorId }) },
            { label: 'Cancel' },
          ],
    });
  };
}
