// The last step before posting: what you climbed, how it went, and a song.
import { useState, type ReactNode } from 'react';

import { Button, IconButton } from '../components/Button';
import { Chip } from '../components/Chip';
import { ClipPlayer } from '../components/ClipPlayer';
import { useDialog } from '../components/Dialog';
import { GradeSelector } from '../components/GradeSelector';
import { Icon } from '../components/Icon';
import { SongPicker, type PickedSong } from '../components/SongPicker';
import { HOLD_COLORS } from '../data/holds';
import { LOOPS } from '../data/media';
import { gymName } from '../data/seed';
import { STYLES } from '../data/styles';
import { useBlobUrl } from '../hooks/useBlobUrl';
import { useVideoSource } from '../hooks/useVideoSource';
import { isObjectionable, makeId, ME, outcomeOf, setOutcome, type Outcome } from '../lib/logic';
import { useNav, type Draft } from '../lib/nav';
import { useStore } from '../lib/store';
import { saveVideo } from '../lib/videoStore';
import type { ClimbStyle, Music, Post, VideoRef } from '../types';

const OUTCOMES: Outcome[] = ['Flash', 'Send', 'Attempt'];
const MAX_ATTEMPTS = 99;

function reopenSong({ music, songLengthSec }: Draft): PickedSong | null {
  if (music?.kind !== 'song' || !songLengthSec) return null;
  const { kind: _, startTimeSec, durationSec, ...song } = music;
  return { song: { ...song, lengthSec: songLengthSec }, startTimeSec, durationSec };
}

export function DetailsScreen({ draft }: { draft: Draft }) {
  const { dispatch } = useStore();
  const nav = useNav();
  const dialog = useDialog();
  const { clip } = draft;
  const [grade, setGrade] = useState(draft.grade);
  const [color, setColor] = useState(draft.color);
  const [result, setResult] = useState({ sent: draft.sent, attempts: draft.attempts });
  const [styles, setStyles] = useState<ClimbStyle[]>(draft.styles ?? []);
  const [music, setMusic] = useState<Music>(draft.music ?? { kind: 'none' });
  const [song, setSong] = useState(() => reopenSong(draft)); // kept so the scrubber can reopen where you left it
  const [pickingSong, setPickingSong] = useState(false);
  const [caption, setCaption] = useState(draft.caption ?? '');
  const [saving, setSaving] = useState(false);

  const blobUrl = useBlobUrl(clip?.kind === 'file' ? clip.blob : null);
  const savedUrl = useVideoSource(clip?.kind === 'ref' ? clip.video : undefined);
  const src = clip?.kind === 'file' ? blobUrl : savedUrl;
  const trim = clip?.kind === 'file' ? clip.trim : clip?.video.trim;
  const outcome = outcomeOf(result);
  const fewest = outcome === 'Send' ? 2 : 1;

  const fields = JSON.stringify([grade, color, result, styles, music, caption]);
  const [original] = useState(fields);

  const close = () => {
    // nothing would be lost
    if (clip?.kind !== 'file' && fields === original) return nav.close();
    dialog({
      title: draft.draftId ? 'Save your changes?' : 'Save this climb for later?',
      choices: [
        { label: 'Save draft', kind: 'primary', onClick: () => void saveDraft() },
        { label: draft.draftId ? 'Discard changes' : 'Discard', kind: 'danger', onClick: nav.close },
        { label: 'Keep editing' },
      ],
    });
  };

  /** Save the clip if it isn't yet, then do something with it. Clips are only saved here, so backing out leaves no stray files. */
  const withVideo = async (use: (video: VideoRef | undefined) => void) => {
    if (saving) return;
    setSaving(true);
    try {
      use(
        clip?.kind === 'file'
          ? { kind: 'saved', name: await saveVideo(clip.blob), ...(clip.trim && { trim: clip.trim }) }
          : clip?.video,
      );
    } catch {
      setSaving(false);
      dialog({ title: "Couldn't save the clip", message: 'Check that your phone has free space, then try again.', choices: [{ label: 'OK' }] });
    }
  };

  const saveDraft = () =>
    withVideo((video) => {
      dispatch({
        type: 'saveDraft',
        draft: {
          id: draft.draftId ?? makeId(), // saving a draft again replaces it
          savedAt: Date.now(),
          video,
          grade,
          color,
          ...result,
          styles,
          music,
          songLengthSec: song?.song.lengthSec,
          caption,
          gymId: draft.gymId,
          logged: draft.logged,
        },
      });
      nav.close();
      dialog({ title: 'Draft saved', message: 'Find it on the + screen or in your Log.', choices: [{ label: 'OK' }] });
    });

  const post = () => {
    if (isObjectionable(caption)) {
      return dialog({
        title: 'Check your wording',
        message: "That doesn't fit the community rules.",
        choices: [{ label: 'Edit' }],
      });
    }
    void withVideo((video) => {
      const finished: Post = {
        id: makeId(),
        authorId: ME,
        createdAt: Date.now(),
        gymId: draft.gymId,
        grade,
        color,
        ...result,
        styles,
        video,
        caption: caption.trim(),
        music,
        bumps: [],
        comments: [],
      };
      const { draftId } = draft;
      dispatch(
        draft.logged
          ? { type: 'addPost', post: finished, draftId }
          : { type: 'postClimb', post: finished, problemId: makeId(), sessionId: makeId(), draftId },
      );
      nav.openFeed('friends'); // your own posts always show there
    });
  };

  const musicName = music.kind === 'song' ? `${music.title} · ${music.artist}` : music.kind === 'loop' ? LOOPS[music.id].title : null;

  return (
    <div className="absolute inset-0 flex flex-col bg-black">
      <div className="relative min-h-0 flex-1">
        {/* off while picking a song, so the two don't play over each other */}
        {!pickingSong && src && <ClipPlayer src={src} trim={trim} music={music} />}
        {!clip && <p className="flex size-full items-center justify-center pt-8 text-[13px] text-muted">No clip for this one. It’ll post as text.</p>}
        <div className="absolute inset-x-0 top-0 bg-linear-to-b from-black/70 to-transparent px-1 pt-safe">
          <IconButton icon="close" label="Close" onClick={close} />
        </div>
      </div>

      <div className="relative z-10 flex max-h-[66%] flex-col rounded-t-3xl bg-card">
        <div className="flex min-h-0 flex-col gap-3 overflow-y-auto pt-3 pb-3">
          <GradeSelector grade={grade} onChange={setGrade} />

          <div className="flex items-center gap-2 px-4">
            <div role="group" aria-label="Outcome" className="flex flex-1 rounded-full bg-raised">
              {OUTCOMES.map((o) => (
                <button key={o} type="button" aria-pressed={o === outcome} onClick={() => setResult(setOutcome(o, result.attempts))} className="min-h-11 flex-1 p-1">
                  <span
                    className={`flex h-9 items-center justify-center rounded-full text-sm font-semibold ${
                      o !== outcome ? 'text-muted' : o === 'Attempt' ? 'bg-chalk text-canvas' : 'bg-send text-on-accent'
                    }`}
                  >
                    {o}
                  </span>
                </button>
              ))}
            </div>
            <div role="group" aria-label="Attempts" className="flex items-center">
              <StepButton icon="minus" label="Fewer attempts" disabled={result.attempts <= fewest} onClick={() => setResult({ ...result, attempts: result.attempts - 1 })} />
              <output aria-label="Attempt count" className="w-6 text-center text-[17px] font-bold tabular-nums">{result.attempts}</output>
              {/* one more try than a flash is a send, which outcomeOf works out */}
              <StepButton icon="climb" label="More attempts" disabled={result.attempts >= MAX_ATTEMPTS} onClick={() => setResult({ ...result, attempts: result.attempts + 1 })} />
            </div>
          </div>

          <ChipRow label="Hold color">
            {Object.entries(HOLD_COLORS).map(([name, hex]) => (
              <Chip key={name} label={name} swatch={hex} selected={name === color} onClick={() => setColor(name === color ? undefined : name)} />
            ))}
          </ChipRow>
          <ChipRow label="Style">
            {STYLES.map((s) => (
              <Chip
                key={s}
                label={s}
                selected={styles.includes(s)}
                onClick={() => setStyles(styles.includes(s) ? styles.filter((x) => x !== s) : [...styles, s])}
              />
            ))}
          </ChipRow>

          <div className="flex items-center px-4">
            <button
              type="button"
              onClick={() => setPickingSong(true)}
              className="flex min-h-11 min-w-0 items-center gap-2 rounded-full bg-raised py-1 pr-4 pl-2 text-[15px] font-semibold active:opacity-70"
            >
              {music.kind === 'song' ? (
                <img src={music.artworkUrl} alt="" className="size-8 rounded-full object-cover" />
              ) : (
                <span className="flex size-8 shrink-0 items-center justify-center text-accent">
                  <Icon name="music" size={18} />
                </span>
              )}
              <span className="truncate">{musicName ?? '+ Add Music'}</span>
            </button>
            {musicName && (
              <IconButton
                icon="close"
                label="Remove music"
                className="text-muted"
                onClick={() => {
                  setMusic({ kind: 'none' });
                  setSong(null);
                }}
              />
            )}
          </div>

          <input
            className="mx-4 min-h-11 shrink-0 rounded-lg bg-raised px-3 text-base"
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            placeholder="Add a caption"
            maxLength={140}
            aria-label="Caption"
          />
        </div>
        <footer className="flex flex-col gap-1 border-t border-line px-4 pt-2.5 pb-[calc(env(safe-area-inset-bottom)+10px)]">
          <div className="flex gap-2">
            <Button disabled={saving} onClick={saveDraft}>
              Save Draft
            </Button>
            <Button kind="primary" className="flex-1" disabled={saving} onClick={post}>
              Post Send
            </Button>
          </div>
          <p className="text-center text-[13px] text-muted">Posting to {gymName(draft.gymId)}</p>
        </footer>
      </div>

      {pickingSong && (
        <SongPicker
          picked={song}
          onClose={() => setPickingSong(false)}
          onPick={(nextMusic, nextSong) => {
            setMusic(nextMusic);
            setSong(nextSong);
            setPickingSong(false);
          }}
        />
      )}
    </div>
  );
}

function ChipRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={label} className="flex shrink-0 gap-2 overflow-x-auto px-4 [scrollbar-width:none]">
      {children}
    </div>
  );
}

function StepButton({ icon, label, disabled, onClick }: { icon: 'minus' | 'climb'; label: string; disabled: boolean; onClick: () => void }) {
  return (
    <button type="button" aria-label={label} disabled={disabled} onClick={onClick} className="flex size-11 items-center justify-center active:opacity-60 disabled:opacity-30">
      <Icon name={icon} size={18} />
    </button>
  );
}
