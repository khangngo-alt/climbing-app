import { useDialog } from '../components/Dialog';
import { useNav } from '../lib/nav';
import { useStore } from '../lib/store';
import type { SavedDraft } from '../types';

/** What you can do with a saved draft: carry on with it, or throw it away. */
export function useDraftActions() {
  const { dispatch } = useStore();
  const nav = useNav();
  const dialog = useDialog();
  return {
    resume: ({ id, savedAt: _, video, ...rest }: SavedDraft) =>
      nav.open({ kind: 'details', draft: { ...rest, draftId: id, clip: video && { kind: 'ref', video } } }),
    remove: (draft: SavedDraft, onDeleted?: () => void) =>
      dialog({
        title: 'Delete this draft?',
        message: draft.logged ? 'The attempts stay in your log.' : 'Its clip is deleted too.',
        choices: [
          {
            label: 'Delete draft',
            kind: 'danger',
            onClick: () => {
              dispatch({ type: 'deleteDraft', draftId: draft.id });
              onDeleted?.();
            },
          },
          { label: 'Cancel' },
        ],
      }),
  };
}
