// The camera. From the + button: film or pick a clip, trim it, then add the details.
// From a problem in a session (problemId): same, but ends with whether you sent it.
import { useEffect, useEffectEvent, useRef, useState, type ChangeEvent } from 'react';

import { Button, IconButton } from '../components/Button';
import { CameraPanel, type CameraHandle, type Facing } from '../components/CameraPanel';
import { Chip } from '../components/Chip';
import { ClipPlayer } from '../components/ClipPlayer';
import { useDialog } from '../components/Dialog';
import { DraftsSheet } from '../components/DraftsSheet';
import { Icon, type IconName } from '../components/Icon';
import { TrimBar } from '../components/TrimBar';
import { DEMO_CLIPS } from '../data/media';
import { useBlobUrl } from '../hooks/useBlobUrl';
import { useWakeLock } from '../hooks/useWakeLock';
import { clampTrim, climbName, clock, MAX_CLIP_SEC, newAttempt, triesToSend } from '../lib/logic';
import { useNav, type DraftClip } from '../lib/nav';
import { useStore } from '../lib/store';
import { readDuration } from '../lib/videoInfo';
import { saveVideo } from '../lib/videoStore';
import type { DemoClipId, Trim, VideoRef } from '../types';

const MAX_SECONDS = 180;
const DELAYS = [0, 3, 10];

// demo clips are only offered in a browser, not in the installed iPhone app
const isNativeApp = () =>
  Boolean((window as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.());

type Review = { kind: 'file'; blob: Blob } | { kind: 'demo'; id: DemoClipId };

export function RecorderScreen({ problemId }: { problemId?: string }) {
  const { state, dispatch } = useStore();
  const nav = useNav();
  const dialog = useDialog();
  const session = state.sessions.find((s) => s.id === state.activeSessionId);
  const problem = session?.problems.find((p) => p.id === problemId);

  const camera = useRef<CameraHandle>(null);
  const picker = useRef<HTMLInputElement>(null);
  const alive = useRef(true);
  const [facing, setFacing] = useState<Facing>('back');
  const [ready, setReady] = useState(false);
  const [delay, setDelay] = useState(problemId ? 10 : 3);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [review, setReview] = useState<Review | null>(null);
  // how long the clip under review is; null when the browser can't tell
  const [length, setLength] = useState<{ src: string; seconds: number | null } | null>(null);
  const [trim, setTrim] = useState<Trim | null>(null);
  const [saving, setSaving] = useState(false);
  const [showDrafts, setShowDrafts] = useState(false);
  useWakeLock();

  const blobUrl = useBlobUrl(review?.kind === 'file' ? review.blob : null);
  const src = review?.kind === 'demo' ? DEMO_CLIPS[review.id].video : blobUrl;
  const measured = src !== null && length?.src === src;

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  useEffect(() => {
    if (!src) return;
    let current = true;
    void readDuration(src).then((found) => {
      if (!current) return;
      setTrim(found === null ? null : clampTrim({ startSec: 0, endSec: MAX_CLIP_SEC }, found));
      setLength({ src, seconds: found });
    });
    return () => {
      current = false;
    };
  }, [src]);

  const notify = (title: string, message?: string) => dialog({ title, message, choices: [{ label: 'OK' }] });

  const startReview = (next: Review) => {
    setCountdown(null);
    setReady(false); // the camera is turned off while you review
    setReview(next);
  };

  const record = async () => {
    if (!camera.current) return;
    setSeconds(0);
    setRecording(true);
    try {
      const blob = await camera.current.record(MAX_SECONDS);
      if (!alive.current) return;
      if (blob) startReview({ kind: 'file', blob });
      else notify('Nothing was recorded', 'Try again.');
    } catch (error) {
      if (alive.current) notify('Recording failed', error instanceof Error ? error.message : undefined);
    } finally {
      if (alive.current) setRecording(false);
    }
  };

  const countdownFinished = useEffectEvent(() => {
    void record();
  });

  useEffect(() => {
    if (countdown === null) return;
    const timer = setTimeout(() => {
      if (countdown > 1) {
        setCountdown(countdown - 1);
      } else {
        setCountdown(null);
        countdownFinished();
      }
    }, 1000);
    return () => clearTimeout(timer);
  }, [countdown]);

  useEffect(() => {
    if (!recording) return;
    const startedAt = Date.now();
    const timer = setInterval(() => setSeconds((Date.now() - startedAt) / 1000), 500);
    return () => clearInterval(timer);
  }, [recording]);

  // Leaving the app ends the recording, so the clip is kept instead of lost.
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState !== 'hidden') return;
      setCountdown(null);
      camera.current?.stop();
    };
    document.addEventListener('visibilitychange', onHide);
    return () => document.removeEventListener('visibilitychange', onHide);
  }, []);

  if (problemId && !problem) return null;

  const close = () => {
    alive.current = false;
    camera.current?.stop();
    nav.close();
  };

  const importVideo = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = ''; // so picking the same file again still works
    if (file) startReview({ kind: 'file', blob: file });
  };

  const pickDemoClip = () => {
    const ids = Object.keys(DEMO_CLIPS) as DemoClipId[];
    startReview({ kind: 'demo', id: ids[(problem?.attempts.length ?? 0) % ids.length] });
  };

  // only remember a trim that leaves something out
  const cut =
    trim && length?.seconds && trim.endSec - trim.startSec < length.seconds - 0.1 ? { trim } : {};

  const next = () => {
    if (!review) return;
    const clip: DraftClip =
      review.kind === 'demo'
        ? { kind: 'ref', video: { kind: 'demo', id: review.id, ...cut } }
        : { kind: 'file', blob: review.blob, ...cut };
    nav.open({
      kind: 'details',
      draft: { clip, grade: 3, attempts: 2, sent: true, gymId: session?.gymId ?? state.profile!.gymId, logged: false },
    });
  };

  const finish = async (sent: boolean) => {
    if (!review || !problem || !session || saving) return;
    setSaving(true);
    try {
      const video: VideoRef =
        review.kind === 'demo'
          ? { kind: 'demo', id: review.id, ...cut }
          : { kind: 'saved', name: await saveVideo(review.blob), ...cut };
      dispatch({ type: 'addAttempt', problemId: problem.id, attempt: newAttempt(sent, video) });
      nav.close();
      if (!sent) return;
      const attempts = triesToSend(problem) ?? problem.attempts.length + 1;
      const draft = {
        clip: { kind: 'ref' as const, video },
        grade: problem.grade,
        color: problem.color,
        attempts,
        sent: true,
        gymId: session.gymId,
        logged: true,
      };
      dialog({
        title: 'Nice send!',
        message: 'Share it with your friends?',
        choices: [
          { label: 'Share it', kind: 'primary', onClick: () => nav.open({ kind: 'details', draft }) },
          { label: 'Keep it private' },
        ],
      });
    } catch {
      if (alive.current) setSaving(false);
      notify("Couldn't save the clip", 'Check that your phone has free space, then try again.');
    }
  };

  const idle = !review && !recording && countdown === null;
  const title = review
    ? 'Trim your clip'
    : problem
      ? `${climbName(problem)} · try ${problem.attempts.length + 1}`
      : 'New climb';

  return (
    <div className="absolute inset-0 overflow-hidden bg-black">
      <div className={review ? 'absolute inset-x-0 top-0 bottom-56' : 'absolute inset-0'}>
        {!review ? (
          <CameraPanel ref={camera} facing={facing} onReady={setReady} />
        ) : (
          src && <ClipPlayer src={src} trim={trim ?? undefined} music={{ kind: 'none' }} />
        )}
      </div>

      <header className="absolute inset-x-0 top-0 z-10 flex min-h-13 items-center justify-between bg-linear-to-b from-black/70 to-transparent px-1 pt-safe">
        <IconButton icon="close" label="Close" onClick={close} />
        <h1 className="text-[17px] font-bold">{title}</h1>
        {idle ? (
          <IconButton icon="flip" label="Flip camera" onClick={() => setFacing(facing === 'back' ? 'front' : 'back')} />
        ) : (
          <span className="size-11" />
        )}
      </header>

      {idle && !problem && state.drafts.length > 0 && (
        <button
          type="button"
          onClick={() => setShowDrafts(true)}
          className="absolute top-[calc(env(safe-area-inset-top)+68px)] left-1/2 z-10 min-h-11 -translate-x-1/2 rounded-full bg-black/65 px-4 text-[15px] font-semibold active:opacity-70"
        >
          Drafts ({state.drafts.length})
        </button>
      )}

      {recording && (
        <div className="absolute top-[calc(env(safe-area-inset-top)+72px)] left-1/2 z-10 flex -translate-x-1/2 items-center gap-2 rounded-2xl bg-black/65 px-3.5 py-1.5">
          <span className="size-2.5 rounded-full bg-danger" />
          <span className="text-[17px] font-bold tabular-nums">{clock(seconds)}</span>
        </div>
      )}

      {review ? (
        <div className="absolute inset-x-0 bottom-0 flex h-56 flex-col justify-end gap-2.5 bg-canvas px-4 pt-3 pb-[calc(env(safe-area-inset-bottom)+8px)]">
          <div className="flex flex-1 flex-col justify-center">
            {src && measured && length.seconds && trim ? (
              <TrimBar src={src} seconds={length.seconds} trim={trim} onChange={setTrim} />
            ) : (
              <p className="text-center text-[13px] text-muted">{measured ? "This clip can't be trimmed here." : 'Reading your clip…'}</p>
            )}
          </div>
          {problem ? (
            <div className="flex gap-2">
              <Button kind="send" className="flex-1" disabled={saving || !measured} onClick={() => finish(true)}>
                Sent it
              </Button>
              <Button className="flex-1" disabled={saving || !measured} onClick={() => finish(false)}>
                Fell
              </Button>
            </div>
          ) : (
            <Button kind="primary" disabled={!measured} onClick={next}>
              Next
            </Button>
          )}
          <Button kind="ghost" disabled={saving} onClick={() => setReview(null)}>
            Discard and retake
          </Button>
        </div>
      ) : (
        <div className="absolute inset-x-0 bottom-0 z-10 flex flex-col gap-3 bg-linear-to-t from-black/80 to-transparent px-4 pt-8 pb-[calc(env(safe-area-inset-bottom)+16px)]">
          {idle && (
            <div role="group" aria-label="Countdown" className="flex items-center justify-center gap-2">
              {DELAYS.map((d) => (
                <Chip key={d} label={d === 0 ? 'No timer' : `${d}s`} selected={d === delay} onClick={() => setDelay(d)} />
              ))}
            </div>
          )}
          <div className="grid grid-cols-3 items-center">
            {idle ? <SideButton icon="gallery" label="Gallery" onClick={() => picker.current?.click()} /> : <span />}
            <button
              type="button"
              aria-label={recording ? 'Stop recording' : 'Record'}
              disabled={!recording && (!ready || countdown !== null)}
              onClick={() => (recording ? camera.current?.stop() : delay === 0 ? void record() : setCountdown(delay))}
              className="flex size-20 items-center justify-center justify-self-center rounded-full border-4 border-white active:opacity-70 disabled:opacity-40"
            >
              <span
                className={`bg-danger transition-all motion-reduce:transition-none ${recording ? 'size-8 rounded-lg' : 'size-15 rounded-full'}`}
              />
            </button>
            {idle && !problem ? (
              <SideButton icon="timer" label="Session" live={session !== undefined} onClick={() => nav.goTo('climb')} />
            ) : (
              <span />
            )}
          </div>
          {idle && !isNativeApp() && (
            <Button kind="ghost" onClick={pickDemoClip}>
              Use demo clip
            </Button>
          )}
          <input ref={picker} type="file" accept="video/*" hidden onChange={importVideo} />
        </div>
      )}

      {showDrafts && <DraftsSheet onClose={() => setShowDrafts(false)} />}

      {countdown !== null && (
        <button
          type="button"
          aria-label="Cancel countdown"
          onClick={() => setCountdown(null)}
          className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-black/55"
        >
          <span className="text-[140px] leading-none font-extrabold tabular-nums">{countdown}</span>
          <span className="text-[15px]">Tap to cancel</span>
        </button>
      )}
    </div>
  );
}

function SideButton({ icon, label, live, onClick }: { icon: IconName; label: string; live?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex min-h-14 w-18 flex-col items-center justify-center gap-1 justify-self-center text-[13px] font-semibold active:opacity-60 ${
        live ? 'text-send' : 'text-white'
      }`}
    >
      <Icon name={icon} />
      {label}
    </button>
  );
}
