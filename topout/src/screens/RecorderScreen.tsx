// Film one attempt: countdown -> record -> say whether you sent it.
import { useEffect, useEffectEvent, useRef, useState, type ChangeEvent } from 'react';

import { Button, IconButton } from '../components/Button';
import { CameraPanel, type CameraHandle, type Capture, type Facing } from '../components/CameraPanel';
import { Chip } from '../components/Chip';
import { ClipPlayer } from '../components/ClipPlayer';
import { useDialog } from '../components/Dialog';
import { DEMO_CLIPS } from '../data/media';
import { useWakeLock } from '../hooks/useWakeLock';
import { clock, gradeLabel, newAttempt, triesToSend } from '../lib/logic';
import { useNav } from '../lib/nav';
import { useStore } from '../lib/store';
import { saveVideo } from '../lib/videoStore';
import type { DemoClipId, VideoRef } from '../types';

const MAX_SECONDS = 180;
const DELAYS = [0, 5, 10];

// demo clips are only offered in a browser, not in the installed iPhone app
const isNativeApp = () =>
  Boolean((window as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.());

type Review = ({ kind: 'file' } & Capture) | { kind: 'demo'; id: DemoClipId };

export function RecorderScreen({ problemId }: { problemId: string }) {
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
  const [delay, setDelay] = useState(10);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [review, setReview] = useState<Review | null>(null);
  const [saving, setSaving] = useState(false);
  useWakeLock();

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  // free the temporary copy of a clip once you're done reviewing it
  useEffect(() => {
    if (review?.kind !== 'file') return;
    return () => URL.revokeObjectURL(review.uri);
  }, [review]);

  const notify = (title: string, message?: string) => dialog({ title, message, choices: [{ label: 'OK' }] });

  const record = async () => {
    if (!camera.current) return;
    setSeconds(0);
    setRecording(true);
    try {
      const capture = await camera.current.record(MAX_SECONDS);
      if (!alive.current) return;
      if (capture) {
        setReady(false); // the camera is turned off while you review
        setReview({ kind: 'file', ...capture });
      } else {
        notify('Nothing was recorded', 'Try again.');
      }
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

  if (!problem || !session) return null;

  const close = () => {
    alive.current = false;
    camera.current?.stop();
    nav.close();
  };

  const importVideo = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = ''; // so picking the same file again still works
    if (!file) return;
    setCountdown(null);
    setReady(false);
    setReview({ kind: 'file', uri: URL.createObjectURL(file), blob: file });
  };

  const pickDemoClip = () => {
    const ids = Object.keys(DEMO_CLIPS) as DemoClipId[];
    setReady(false);
    setReview({ kind: 'demo', id: ids[problem.attempts.length % ids.length] });
  };

  const finish = async (sent: boolean) => {
    if (!review || saving) return;
    setSaving(true);
    try {
      const video: VideoRef =
        review.kind === 'demo' ? { kind: 'demo', id: review.id } : { kind: 'saved', name: await saveVideo(review) };
      dispatch({ type: 'addAttempt', problemId, attempt: newAttempt(sent, video) });
      nav.close();
      if (!sent) return;
      const tries = triesToSend(problem) ?? problem.attempts.length + 1;
      const draft = { video, grade: problem.grade, color: problem.color, attempts: tries, sent: true, gymId: session.gymId };
      dialog({
        title: 'Nice send!',
        message: 'Share it with your gym?',
        choices: [
          { label: 'Share it', kind: 'primary', onClick: () => nav.open({ kind: 'compose', draft }) },
          { label: 'Keep it private' },
        ],
      });
    } catch {
      if (alive.current) setSaving(false);
      notify("Couldn't save the clip", 'Check that your phone has free space, then try again.');
    }
  };

  const title = `${gradeLabel(problem.grade)} ${problem.color} · try ${problem.attempts.length + 1}`;

  return (
    <div className="absolute inset-0 flex flex-col bg-black pt-[env(safe-area-inset-top)] pb-[calc(env(safe-area-inset-bottom)+12px)]">
      <header className="flex min-h-13 items-center justify-between px-1">
        <IconButton icon="close" label="Close" onClick={close} />
        <h1 className="text-[17px] font-bold">{title}</h1>
        {!review && !recording && countdown === null ? (
          <IconButton icon="flip" label="Flip camera" onClick={() => setFacing(facing === 'back' ? 'front' : 'back')} />
        ) : (
          <span className="size-11" />
        )}
      </header>

      <div className="relative min-h-0 flex-1 overflow-hidden bg-card">
        {review ? (
          <ClipPlayer src={review.kind === 'demo' ? DEMO_CLIPS[review.id].video : review.uri} music={{ kind: 'none' }} />
        ) : (
          <CameraPanel ref={camera} facing={facing} onReady={setReady} />
        )}
        {countdown !== null && (
          <button
            type="button"
            aria-label="Cancel countdown"
            onClick={() => setCountdown(null)}
            className="absolute inset-0 flex flex-col items-center justify-center bg-black/55"
          >
            <span className="text-[140px] leading-none font-extrabold tabular-nums">{countdown}</span>
            <span className="text-[15px]">Tap to cancel</span>
          </button>
        )}
        {recording && (
          <div className="absolute top-3 left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-2xl bg-black/65 px-3.5 py-1.5">
            <span className="size-2.5 rounded-full bg-danger" />
            <span className="text-[17px] font-bold tabular-nums">{clock(seconds)}</span>
          </div>
        )}
      </div>

      <div className="flex flex-col gap-2.5 px-4 pt-3">
        {review ? (
          <>
            <div className="flex gap-2">
              <Button kind="send" className="flex-1" disabled={saving} onClick={() => finish(true)}>
                Sent it
              </Button>
              <Button className="flex-1" disabled={saving} onClick={() => finish(false)}>
                Fell
              </Button>
            </div>
            <Button kind="ghost" disabled={saving} onClick={() => setReview(null)}>
              Discard and retake
            </Button>
          </>
        ) : recording ? (
          <Button kind="primary" className="min-h-16" onClick={() => camera.current?.stop()}>
            Stop recording
          </Button>
        ) : (
          <>
            <div className="flex items-center justify-center gap-2">
              <span className="text-[13px] text-muted">Countdown</span>
              {DELAYS.map((d) => (
                <Chip key={d} label={d === 0 ? 'Off' : `${d}s`} selected={d === delay} onClick={() => setDelay(d)} />
              ))}
            </div>
            <Button
              kind="primary"
              className="min-h-16"
              disabled={!ready || countdown !== null}
              onClick={() => (delay === 0 ? void record() : setCountdown(delay))}
            >
              Record
            </Button>
            <div className="flex gap-2">
              <Button kind="ghost" className="flex-1" onClick={() => picker.current?.click()}>
                Import video
              </Button>
              {!isNativeApp() && (
                <Button kind="ghost" className="flex-1" onClick={pickDemoClip}>
                  Use demo clip
                </Button>
              )}
            </div>
            <input ref={picker} type="file" accept="video/*" hidden onChange={importVideo} />
          </>
        )}
      </div>
    </div>
  );
}
