// Everything about one climb on a single page: its clip, grade, song and who sees it.
// Used for a new climb, a saved draft, and editing a post.
import { useRef, useState, type ChangeEvent, type ReactNode } from 'react';

import { ClipPlayer } from '../components/ClipPlayer';
import { CoverSheet, TagSheet, TrimSheet } from '../components/ClipSheets';
import { ClipThumb } from '../components/ClipThumb';
import { useDialog } from '../components/Dialog';
import { GradeSelector } from '../components/GradeSelector';
import { GymPicker } from '../components/GymPicker';
import { Icon, type IconName } from '../components/Icon';
import { Sheet } from '../components/Sheet';
import { SongPicker, type PickedSong } from '../components/SongPicker';
import { HOLD_COLORS } from '../data/holds';
import { OUTCOME_LOOK } from '../data/outcomes';
import { LOOPS } from '../data/media';
import { STYLES } from '../data/styles';
import { useBlobUrl } from '../hooks/useBlobUrl';
import { useClimbers } from '../hooks/useClimbers';
import { useClipLength } from '../hooks/useClipLength';
import { useGymName } from '../hooks/useGymName';
import { useVideoSource } from '../hooks/useVideoSource';
import { latestClip } from '../lib/cloudClips';
import { clampTrim, gradeLabel, isObjectionable, makeId, MAX_CLIP_SEC, ME, outcomeOf, plural, PREVIEW_SEC, setOutcome, type Outcome } from '../lib/logic';
import { useNav, type Draft, type DraftClip } from '../lib/nav';
import { useStore } from '../lib/store';
import { saveVideo } from '../lib/videoStore';
import type { Audience, ClimbStyle, Music, Trim, VideoRef } from '../types';

const OUTCOMES: Outcome[] = ['Flash', 'Send', 'Attempt'];
const OUTCOME_WORDS: Record<Outcome, string> = { Flash: 'Flashed', Send: 'Sent', Attempt: 'Projecting' };
const MAX_ATTEMPTS = 99;

function reopenSong({ music, songLengthSec }: Draft): PickedSong | null {
  if (music?.kind !== 'song') return null;
  const { kind: _, startTimeSec, durationSec, previewStartSec, ...song } = music;
  // posts don't keep the song's length, but its preview is enough to choose from
  return { song: { ...song, lengthSec: songLengthSec ?? PREVIEW_SEC }, startTimeSec, durationSec, ...(previewStartSec !== undefined && { previewStartSec }) };
}

export function DetailsScreen({ draft }: { draft: Draft }) {
  const { state, dispatch, cloud } = useStore();
  const { nameOf: climberName } = useClimbers();
  const nav = useNav();
  const dialog = useDialog();
  const picker = useRef<HTMLInputElement>(null);
  const editing = draft.postId !== undefined;
  const gymName = useGymName();
  // a new climb that's part of a session happened at that session's gym; a post can be corrected later
  const canMove = editing || (!draft.logged && !state.activeSessionId);

  const [clip, setClip] = useState<DraftClip | undefined>(draft.clip);
  const firstClip = draft.clip?.kind === 'ref' ? draft.clip.video : draft.clip;
  const [chosenTrim, setTrim] = useState<Trim | undefined>(firstClip?.trim);
  const [coverSec, setCoverSec] = useState<number | undefined>(firstClip?.coverSec);
  const [grade, setGrade] = useState(draft.grade);
  const [color, setColor] = useState(draft.color);
  const [result, setResult] = useState({ sent: draft.sent, attempts: draft.attempts });
  const [styles, setStyles] = useState<ClimbStyle[]>(draft.styles ?? []);
  const [music, setMusic] = useState<Music>(draft.music ?? { kind: 'none' });
  const [song, setSong] = useState(() => reopenSong(draft)); // kept so the scrubber can reopen where you left it
  const [caption, setCaption] = useState(draft.caption ?? '');
  const [tagged, setTagged] = useState<string[]>(draft.taggedIds ?? []);
  const [audience, setAudience] = useState<Audience>(draft.audience ?? 'friends');
  const [gymId, setGymId] = useState(draft.gymId);
  const [playing, setPlaying] = useState(false);
  const [panel, setPanel] = useState<'trim' | 'cover' | 'song' | 'tag' | 'gym' | null>(null);
  const [saving, setSaving] = useState(false);

  const blobUrl = useBlobUrl(clip?.kind === 'file' ? clip.blob : null);
  const savedUrl = useVideoSource(clip?.kind === 'ref' ? clip.video : undefined);
  const src = clip?.kind === 'file' ? blobUrl : savedUrl;
  const length = useClipLength(src);
  // a long clip added on this screen starts out as its first 30 seconds
  const trim = chosenTrim ?? (length && length > MAX_CLIP_SEC + 0.1 ? clampTrim({ startSec: 0, endSec: MAX_CLIP_SEC }, length) : undefined);
  const extras = { ...(trim && { trim }), ...(coverSec !== undefined && { coverSec }) };
  /** The clip we already have, with this screen's trim and cover. */
  const recut = (video: VideoRef): VideoRef => {
    const { trim: oldTrim, coverSec: oldCover, ...file } = latestClip(video);
    // an uploaded clip's picture was made for its old cover
    const newCover = (coverSec ?? trim?.startSec) !== (oldCover ?? oldTrim?.startSec);
    return { ...file, ...(file.kind === 'cloud' && newCover && { poster: undefined }), ...extras } as VideoRef;
  };
  const shown: VideoRef | undefined = clip && (clip.kind === 'ref' ? recut(clip.video) : { kind: 'saved', name: '', ...extras });
  // a new file's length decides its trim, so wait for it
  const busy = saving || (clip?.kind === 'file' && length === undefined);

  const outcome = outcomeOf(result);
  const fewest = outcome === 'Send' ? 2 : 1;
  const friendCount = state.friendIds.length;

  const fields = JSON.stringify([clip?.kind, chosenTrim, coverSec, grade, color, result, styles, music, caption, tagged, audience, gymId]);
  const [original] = useState(fields);

  const openPanel = (next: typeof panel) => {
    setPlaying(false); // so the clip and a panel never play over each other
    setPanel(next);
  };

  const addClip = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = ''; // so picking the same file again still works
    if (!file) return;
    setClip({ kind: 'file', blob: file });
    setTrim(undefined);
    setCoverSec(undefined);
  };

  const removeClip = () =>
    dialog({
      title: 'Remove this clip?',
      message: 'You can add another one, or post without.',
      choices: [
        {
          label: 'Remove clip',
          kind: 'danger',
          onClick: () => {
            setPlaying(false);
            setClip(undefined);
            setTrim(undefined);
            setCoverSec(undefined);
          },
        },
        { label: 'Cancel' },
      ],
    });

  const close = () => {
    // nothing would be lost
    if (clip?.kind !== 'file' && fields === original) return nav.close();
    const kept = editing || draft.draftId !== undefined;
    dialog({
      title: kept ? 'Save your changes?' : 'Save this climb for later?',
      choices: [
        editing
          ? { label: 'Save changes', kind: 'primary', onClick: submit }
          : { label: 'Save draft', kind: 'primary', onClick: () => void saveDraft() },
        { label: kept ? 'Discard changes' : 'Discard', kind: 'danger', onClick: nav.close },
        { label: 'Keep editing' },
      ],
    });
  };

  /** Save the clip if it isn't yet, then do something with it. Clips are only saved here, so backing out leaves no stray files. */
  const withVideo = async (use: (video: VideoRef | undefined) => void) => {
    if (busy) return;
    setSaving(true);
    try {
      if (clip?.kind === 'file') use({ kind: 'saved', name: await saveVideo(clip.blob), ...extras });
      else use(clip && recut(clip.video));
    } catch {
      setSaving(false);
      dialog({ title: "Couldn't save the clip", message: 'Check that your phone has free space, then try again.', choices: [{ label: 'OK' }] });
    }
  };

  const climb = { grade, color, ...result, styles, music, taggedIds: tagged, audience };

  const saveDraft = () =>
    withVideo((video) => {
      dispatch({
        type: 'saveDraft',
        draft: {
          ...climb,
          id: draft.draftId ?? makeId(), // saving a draft again replaces it
          savedAt: Date.now(),
          video,
          songLengthSec: song?.song.lengthSec,
          caption,
          gymId,
          logged: draft.logged,
        },
      });
      nav.close();
      dialog({ title: 'Draft saved', message: 'Find it on the + screen or on your profile.', choices: [{ label: 'OK' }] });
    });

  const submit = () => {
    if (isObjectionable(caption)) {
      return dialog({ title: 'Check your wording', message: "That doesn't fit the community rules.", choices: [{ label: 'Edit' }] });
    }
    void withVideo((video) => {
      const changes = { ...climb, video, caption: caption.trim() };
      if (draft.postId) {
        dispatch({ type: 'editPost', postId: draft.postId, changes: { ...changes, gymId }, sessionId: makeId() });
        return nav.close();
      }
      const post = { ...changes, id: makeId(), authorId: ME, createdAt: Date.now(), gymId, bumps: [], comments: [] };
      const { draftId } = draft;
      dispatch(draft.logged ? { type: 'addPost', post, draftId } : { type: 'postClimb', post, problemId: makeId(), sessionId: makeId(), draftId });
      // go where the new post shows up
      if (audience === 'me') nav.openHub('me');
      else nav.openFeed('friends');
    });
  };

  // with an account, sharing means everyone on Topout; in the demo it's the sample friends
  const shared = cloud ? 'Everyone' : `Friends · ${plural(friendCount, 'person', 'people')}`;

  const pickAudience = () =>
    dialog({
      title: 'Who can see this?',
      choices: [
        { label: shared, kind: audience === 'friends' ? 'primary' : 'secondary', onClick: () => setAudience('friends') },
        { label: 'Only me', kind: audience === 'me' ? 'primary' : 'secondary', onClick: () => setAudience('me') },
      ],
    });

  const tries = plural(result.attempts, 'try', 'tries').replace(/^\d+ /, '');

  return (
    <div className="absolute inset-0 flex flex-col bg-canvas pt-safe">
      <header className="relative flex min-h-14 shrink-0 items-center justify-center px-14">
        <h1 className="font-display text-[36px] leading-none">
          {editing ? 'Edit climb' : 'New climb'}
          <span className="text-accent">.</span>
        </h1>
        <button type="button" aria-label="Close" onClick={close} className="absolute right-2 flex size-11 items-center justify-center press">
          <Icon name="close" />
        </button>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 pt-4 pb-4">
        {/* the clip */}
        <div className="relative mx-auto aspect-4/5 w-[min(60%,28dvh)] min-w-52 overflow-hidden rounded-3xl border border-white/10 bg-black">
          {!shown ? (
            <button type="button" onClick={() => picker.current?.click()} className="flex size-full flex-col items-center justify-center gap-2 bg-card text-[15px] font-semibold text-muted press">
              <Icon name="gallery" size={28} />
              Add a clip
            </button>
          ) : (
            <>
              {playing && src ? (
                <ClipPlayer src={src} trim={trim} music={music} />
              ) : (
                <>
                  <ClipThumb video={shown} src={src} whole />
                  {src === null && clip?.kind === 'ref' && (
                    <p className="absolute inset-0 flex items-center justify-center p-6 text-center text-[13px] text-muted">{clip.video.kind === 'cloud' ? 'This clip couldn’t be loaded.' : 'This clip is no longer on this device.'}</p>
                  )}
                  {src && (
                    <button type="button" aria-label="Play clip" onClick={() => setPlaying(true)} className="absolute inset-0 flex items-center justify-center">
                      <span className="flex size-14 items-center justify-center rounded-full border border-white/20 bg-black/60 pl-0.5 text-white backdrop-blur-md">
                        <Icon name="play" size={24} filled />
                      </span>
                    </button>
                  )}
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-linear-to-t from-black/85 to-transparent p-3.5 pt-12">
                    <p className="truncate text-[10px] font-semibold tracking-[0.15em] uppercase">{styles[0] ?? gymName(gymId)}</p>
                    <p className="font-display text-[20px] leading-tight">{gradeLabel(grade)}</p>
                    <p className="font-mono text-[10px] text-chalk/75">
                      {result.attempts} {tries}
                    </p>
                  </div>
                  {src && length && <Pill icon="gallery" label="Cover" onClick={() => openPanel('cover')} className="bottom-1 left-1/2 -translate-x-1/2" />}
                </>
              )}
              {src && length && <Pill icon="edit" label="Edit" name="Edit clip" onClick={() => openPanel('trim')} className="top-1 left-1" />}
              <Pill icon="close" label="Remove clip" iconOnly onClick={removeClip} className="top-1 right-1" />
            </>
          )}
          <input ref={picker} type="file" accept="video/*" hidden onChange={addClip} />
        </div>

        {/* the headline numbers */}
        <div className="-mx-4 pt-3">
          <GradeSelector grade={grade} onChange={setGrade} />
        </div>
        <div role="group" aria-label="Attempts" className="flex items-center justify-center gap-1 text-muted">
          <Step icon="minus" label="Fewer attempts" disabled={result.attempts <= fewest} onClick={() => setResult({ ...result, attempts: result.attempts - 1 })} />
          <p className="min-w-44 text-center font-mono text-[14px] uppercase">
            <span className={OUTCOME_LOOK[outcome].text}>{OUTCOME_WORDS[outcome]}</span> – <output aria-label="Attempt count">{result.attempts}</output> {tries}
          </p>
          {/* one more try than a flash is a send, which outcomeOf works out */}
          <Step icon="climb" label="More attempts" disabled={result.attempts >= MAX_ATTEMPTS} onClick={() => setResult({ ...result, attempts: result.attempts + 1 })} />
        </div>

        {/* everything else */}
        <div className="mt-3 flex flex-col divide-y divide-line rounded-3xl border border-line bg-card px-4">
          <TagRow icon="check" label="Outcome">
            {OUTCOMES.map((o) => (
              <Tag key={o} label={o} on={o === outcome} look={OUTCOME_LOOK[o].tag} onClick={() => setResult(setOutcome(o, result.attempts))} />
            ))}
          </TagRow>
          <TagRow icon="tag" label="Style" scrolls>
            {STYLES.map((s) => (
              <Tag key={s} label={s} on={styles.includes(s)} onClick={() => setStyles(styles.includes(s) ? styles.filter((x) => x !== s) : [...styles, s])} />
            ))}
          </TagRow>
          <TagRow icon="hold" label="Hold color" scrolls>
            {Object.entries(HOLD_COLORS).map(([name, hex]) => (
              <Tag key={name} label={name} dot={hex} on={name === color} onClick={() => setColor(name === color ? undefined : name)} />
            ))}
          </TagRow>
          <label className="flex min-h-14 items-center gap-3.5">
            <Icon name="feed" className="text-muted" />
            <input
              className="min-h-11 min-w-0 flex-1 bg-transparent text-base outline-offset-4"
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="Add a caption"
              maxLength={140}
              aria-label="Caption"
            />
          </label>
          <div className="flex min-h-14 items-center">
            <button type="button" onClick={() => openPanel('song')} className="flex min-h-14 min-w-0 flex-1 items-center gap-3.5 text-left active:opacity-70">
              {music.kind === 'song' ? (
                <img src={music.artworkUrl} alt="" className="-mx-0.5 size-[26px] shrink-0 rounded-md object-cover" />
              ) : (
                <Icon name="music" className="text-muted" />
              )}
              {music.kind === 'none' || music.kind === 'tag' ? (
                <>
                  <span className="min-w-0 flex-1 truncate text-base text-muted">{music.kind === 'tag' ? music.title : 'Add music'}</span>
                  <Icon name="next" size={18} className="text-muted" />
                </>
              ) : (
                <>
                  <span className="min-w-0 flex-1 truncate text-base">{music.kind === 'song' ? music.title : LOOPS[music.id].title}</span>
                  <span className="max-w-[35%] truncate text-[13px] text-muted">{music.kind === 'song' ? music.artist : 'Topout'}</span>
                </>
              )}
            </button>
            {(music.kind === 'song' || music.kind === 'loop') && (
              <button
                type="button"
                aria-label="Remove music"
                onClick={() => {
                  setMusic({ kind: 'none' });
                  setSong(null);
                }}
                className="-mr-3 flex size-11 items-center justify-center text-muted press"
              >
                <Icon name="close" size={18} />
              </button>
            )}
          </div>
          <button type="button" onClick={() => openPanel('tag')} className="flex min-h-14 items-center gap-3.5 text-left active:opacity-70">
            <Icon name="me" className="text-muted" />
            <span className={`min-w-0 flex-1 truncate text-base ${tagged.length === 0 ? 'text-muted' : ''}`}>
              {tagged.length === 0 ? 'Tag people' : `With ${tagged.map(climberName).join(', ')}`}
            </span>
            <Icon name="next" size={18} className="text-muted" />
          </button>
          <button
            type="button"
            disabled={!canMove}
            onClick={() => openPanel('gym')}
            className="flex min-h-14 items-center gap-3.5 text-left enabled:active:opacity-70"
          >
            <Icon name="pin" className="text-muted" />
            <span className="min-w-0 flex-1 truncate text-base">{gymName(gymId)}</span>
            {canMove && <Icon name="next" size={18} className="text-muted" />}
          </button>
        </div>
      </div>

      <footer className="flex shrink-0 flex-col gap-2.5 px-4 pt-2 pb-[calc(var(--safe-bottom)+12px)]">
        <div className="flex justify-center gap-2">
          <button type="button" onClick={pickAudience} className="flex min-h-11 items-center gap-1.5 rounded-full border border-line bg-card px-3.5 text-[14px] whitespace-nowrap font-semibold press">
            <Icon name={audience === 'me' ? 'me' : 'friends'} size={18} className="text-muted" />
            {audience === 'me' ? 'Only me' : shared}
            <Icon name="down" size={16} className="text-muted" />
          </button>
          {!editing && (
            <button type="button" disabled={busy} onClick={saveDraft} className="min-h-11 rounded-full border border-line bg-card px-3.5 text-[14px] whitespace-nowrap font-semibold press disabled:opacity-40">
              Save Draft
            </button>
          )}
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={submit}
          className="flex min-h-14 items-center justify-center gap-2.5 rounded-full bg-chalk text-[17px] font-bold text-canvas press disabled:opacity-40"
        >
          <Icon name="check" size={20} />
          {editing ? 'Save changes' : 'Post Send'}
        </button>
      </footer>

      {panel === 'trim' && src && (
        <TrimSheet
          key={length}
          src={src}
          seconds={length ?? 0}
          trim={trim ?? { startSec: 0, endSec: length ?? 0 }}
          onClose={() => setPanel(null)}
          onDone={(next) => {
            const cuts = length && next.endSec - next.startSec < length - 0.1;
            setTrim(cuts ? next : undefined);
            // a cover from a part that's now cut off no longer makes sense
            if (coverSec !== undefined && (coverSec < next.startSec || coverSec > next.endSec)) setCoverSec(undefined);
            setPanel(null);
          }}
        />
      )}
      {panel === 'cover' && src && length && (
        <CoverSheet
          src={src}
          range={trim ?? { startSec: 0, endSec: length }}
          coverSec={coverSec ?? trim?.startSec ?? 0}
          onClose={() => setPanel(null)}
          onDone={(next) => {
            setCoverSec(next);
            setPanel(null);
          }}
        />
      )}
      {panel === 'tag' && <TagSheet tagged={tagged} onChange={setTagged} onClose={() => setPanel(null)} />}
      {panel === 'gym' && (
        <Sheet title="Where was this?" onClose={() => setPanel(null)}>
          <GymPicker
            selected={gymId}
            onSelect={(id) => {
              setGymId(id);
              setPanel(null);
            }}
          />
        </Sheet>
      )}
      {panel === 'song' && (
        <SongPicker
          picked={song}
          onClose={() => setPanel(null)}
          onPick={(nextMusic, nextSong) => {
            setMusic(nextMusic);
            setSong(nextSong);
            setPanel(null);
          }}
        />
      )}
    </div>
  );
}

/** A small glass button on the clip, with a 44px tap area around it. */
function Pill({ icon, label, name = label, iconOnly, onClick, className }: { icon: IconName; label: string; name?: string; iconOnly?: boolean; onClick: () => void; className: string }) {
  return (
    <button type="button" aria-label={name} onClick={onClick} className={`absolute z-10 flex size-auto min-h-11 min-w-11 items-center justify-center p-1.5 press ${className}`}>
      <span className={`flex h-8 items-center justify-center gap-1.5 rounded-full border border-white/15 bg-black/60 text-[13px] font-semibold text-white backdrop-blur-md ${iconOnly ? 'w-8' : 'px-3'}`}>
        <Icon name={icon} size={14} />
        {!iconOnly && label}
      </span>
    </button>
  );
}

function Step({ icon, label, disabled, onClick }: { icon: 'minus' | 'climb'; label: string; disabled: boolean; onClick: () => void }) {
  return (
    <button type="button" aria-label={label} disabled={disabled} onClick={onClick} className="flex size-11 items-center justify-center press disabled:opacity-30">
      <Icon name={icon} size={18} />
    </button>
  );
}

/** A row of choices. `scrolls`: more than fit, so fade the edge and offer a button to move along. */
function TagRow({ icon, label, scrolls, children }: { icon: IconName; label: string; scrolls?: boolean; children: ReactNode }) {
  const row = useRef<HTMLDivElement>(null);
  return (
    <div className="flex min-h-14 items-center gap-3.5">
      <Icon name={icon} className="text-muted" />
      <div
        ref={row}
        role="group"
        aria-label={label}
        className={`flex min-w-0 flex-1 gap-2 overflow-x-auto [scrollbar-width:none] ${scrolls ? 'mask-r-from-85% pr-8' : ''}`}
      >
        {children}
      </div>
      {scrolls && (
        <button
          type="button"
          aria-label={`More: ${label}`}
          onClick={() => {
            const el = row.current;
            if (!el) return;
            const atEnd = el.scrollLeft + el.clientWidth >= el.scrollWidth - 4;
            el.scrollTo({ left: atEnd ? 0 : el.scrollLeft + el.clientWidth * 0.7, behavior: 'smooth' });
          }}
          className="-mr-3 flex size-11 shrink-0 items-center justify-center text-muted press"
        >
          <Icon name="next" size={18} />
        </button>
      )}
    </div>
  );
}

function Tag({ label, on, dot, look = 'border-accent bg-accent/20', onClick }: { label: string; on: boolean; dot?: string; look?: string; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={`flex min-h-9 shrink-0 items-center gap-2 rounded-full border px-3.5 text-[14px] font-semibold press ${
        on ? `${look} text-chalk` : 'border-line bg-raised/50 text-muted'
      }`}
    >
      {dot && <span className="size-2.5 rounded-full" style={{ background: dot }} />}
      {label}
    </button>
  );
}
