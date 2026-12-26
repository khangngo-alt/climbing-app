import { useNow } from '../hooks/useNow';
import { useVideoSource } from '../hooks/useVideoSource';
import { climbName, outcomeOf, timeAgo } from '../lib/logic';
import { useNav } from '../lib/nav';
import { useStore } from '../lib/store';
import type { SavedDraft } from '../types';
import { IconButton } from './Button';
import { ClipThumb } from './ClipThumb';
import { useDialog } from './Dialog';
import { Icon } from './Icon';
import { Sheet } from './Sheet';

/** Climbs you saved without posting. `onClose` is for screens that show this on top of themselves. */
export function DraftsSheet({ onClose }: { onClose?: () => void }) {
  const { state } = useStore();
  const nav = useNav();
  return (
    <Sheet title="Drafts" onClose={onClose ?? nav.close}>
      {state.drafts.length === 0 && <p className="py-6 text-center text-[15px] text-muted">No drafts. Climbs you save for later show up here.</p>}
      {state.drafts.map((draft) => (
        <DraftRow key={draft.id} draft={draft} />
      ))}
    </Sheet>
  );
}

function DraftRow({ draft }: { draft: SavedDraft }) {
  const { dispatch } = useStore();
  const nav = useNav();
  const dialog = useDialog();
  const now = useNow();
  const src = useVideoSource(draft.video);
  const name = climbName(draft);

  const resume = () => {
    const { id, savedAt: _, video, ...rest } = draft;
    nav.open({ kind: 'details', draft: { ...rest, draftId: id, clip: video && { kind: 'ref', video } } });
  };

  const remove = () =>
    dialog({
      title: 'Delete this draft?',
      message: draft.logged ? 'The attempts stay in your log.' : 'Its clip is deleted too.',
      choices: [
        { label: 'Delete draft', kind: 'danger', onClick: () => dispatch({ type: 'deleteDraft', draftId: draft.id }) },
        { label: 'Cancel' },
      ],
    });

  return (
    <div className="flex items-center gap-1">
      <button
        type="button"
        aria-label={`Resume draft ${name}`}
        onClick={resume}
        className="flex min-w-0 flex-1 items-center gap-3 rounded-xl text-left active:opacity-70"
      >
        <span className="relative flex h-18 w-14 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-raised text-muted">
          {draft.video ? <ClipThumb video={draft.video} src={src} /> : <Icon name="comment" />}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[17px] font-bold">
            {name} · {outcomeOf(draft)}
          </span>
          <span className="block truncate text-[15px]">{draft.caption || 'No caption yet'}</span>
          <span className="block text-[13px] text-muted">Saved {timeAgo(draft.savedAt, now)}</span>
        </span>
      </button>
      <IconButton icon="trash" label={`Delete draft ${name}`} className="text-muted" onClick={remove} />
    </div>
  );
}
