import { useDraftActions } from '../hooks/useDraftActions';
import { useNow } from '../hooks/useNow';
import { useVideoSource } from '../hooks/useVideoSource';
import { climbName, outcomeOf, timeAgo } from '../lib/logic';
import { useNav } from '../lib/nav';
import { useStore } from '../lib/store';
import type { SavedDraft } from '../types';
import { IconButton } from './Button';
import { ClipThumb } from './ClipThumb';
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
  const { resume, remove } = useDraftActions();
  const now = useNow();
  const src = useVideoSource(draft.video);
  const name = climbName(draft);

  return (
    <div className="flex items-center gap-1">
      <button
        type="button"
        aria-label={`Resume draft ${name}`}
        onClick={() => resume(draft)}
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
      <IconButton icon="trash" label={`Delete draft ${name}`} className="text-muted" onClick={() => remove(draft)} />
    </div>
  );
}
