// The live camera and recorder, using the standard browser APIs. The same code
// runs in the iPhone app once the camera permission text is added (see README).
import { useCallback, useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react';

import { Button } from './Button';

export type Capture = { uri: string; blob: Blob };

export type CameraHandle = {
  /** Resolves with the clip once stop() is called or the time limit is hit. */
  record: (maxSeconds: number) => Promise<Capture | null>;
  stop: () => void;
};

export type Facing = 'back' | 'front';

async function openStream(facing: Facing): Promise<MediaStream> {
  // 720p keeps a three-minute clip to a manageable size
  const video = {
    facingMode: facing === 'back' ? 'environment' : 'user',
    width: { ideal: 1280 },
    height: { ideal: 720 },
  };
  try {
    return await navigator.mediaDevices.getUserMedia({ video, audio: true });
  } catch {
    return navigator.mediaDevices.getUserMedia({ video }); // no mic is fine
  }
}

// remembered while the app is open, so the camera comes back after a review
let turnedOn = false;

export function CameraPanel({
  ref,
  facing,
  onReady,
}: {
  ref: Ref<CameraHandle>;
  facing: Facing;
  onReady: (ready: boolean) => void;
}) {
  const [wanted, setWanted] = useState(() => turnedOn);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [failed, setFailed] = useState(false);
  const recorder = useRef<MediaRecorder | null>(null);

  useEffect(() => {
    if (!wanted) return;
    let cancelled = false;
    let opened: MediaStream | null = null;
    onReady(false);
    openStream(facing)
      .then((s) => {
        if (cancelled) return s.getTracks().forEach((t) => t.stop());
        opened = s;
        setStream(s);
        setFailed(false);
        onReady(true);
      })
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
      opened?.getTracks().forEach((t) => t.stop());
      setStream(null);
    };
    // onReady is a state setter, so it never changes
  }, [wanted, facing, onReady]);

  const attach = useCallback(
    (node: HTMLVideoElement | null) => {
      if (node) node.srcObject = stream;
    },
    [stream],
  );

  useImperativeHandle(
    ref,
    () => ({
      record: (maxSeconds) =>
        new Promise<Capture | null>((resolve, reject) => {
          if (!stream) return resolve(null);
          const type = ['video/mp4', 'video/webm'].find((t) => MediaRecorder.isTypeSupported(t));
          const rec = new MediaRecorder(stream, {
            ...(type && { mimeType: type }),
            videoBitsPerSecond: 2_500_000,
          });
          const chunks: Blob[] = [];
          const limit = setTimeout(() => rec.state === 'recording' && rec.stop(), maxSeconds * 1000);
          rec.ondataavailable = (e) => e.data.size > 0 && chunks.push(e.data);
          rec.onerror = () => reject(new Error('Recording failed'));
          rec.onstop = () => {
            clearTimeout(limit);
            if (chunks.length === 0) return resolve(null);
            const blob = new Blob(chunks, { type: rec.mimeType });
            resolve({ uri: URL.createObjectURL(blob), blob });
          };
          recorder.current = rec;
          rec.start();
        }),
      stop: () => {
        if (recorder.current?.state === 'recording') recorder.current.stop();
      },
    }),
    [stream],
  );

  if (!stream) {
    return (
      <div className="flex size-full flex-col items-center justify-center gap-3.5 p-6 text-center">
        <p className="text-[15px]">
          {failed
            ? "The camera isn't available. Check the camera permission, or import a video below."
            : 'Film an attempt with this device, or import a video below.'}
        </p>
        {!failed && (
          <Button
            kind="primary"
            onClick={() => {
              turnedOn = true;
              setWanted(true);
            }}
          >
            Turn on camera
          </Button>
        )}
      </div>
    );
  }

  return (
    <video
      ref={attach}
      autoPlay
      muted
      playsInline
      className={`absolute inset-0 size-full object-cover ${facing === 'front' ? '-scale-x-100' : ''}`}
    />
  );
}
