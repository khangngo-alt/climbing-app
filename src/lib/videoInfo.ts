// Facts about a video file that the browser only tells you after loading it.

const wait = (target: HTMLVideoElement, event: string, ms = 5000) =>
  new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`No ${event}`)), ms);
    const done = (fn: () => void) => () => {
      clearTimeout(timer);
      fn();
    };
    target.addEventListener(event, done(resolve), { once: true });
    target.addEventListener('error', done(() => reject(new Error('Unreadable video'))), { once: true });
  });

function hiddenVideo(src: string): HTMLVideoElement {
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  if (src.startsWith('http')) video.crossOrigin = 'anonymous'; // lets us copy pictures out of uploaded clips
  video.src = src;
  return video;
}

function release(video: HTMLVideoElement) {
  video.removeAttribute('src');
  video.load();
}

/** How long a clip is, or null if the browser can't tell. */
export async function readDuration(src: string): Promise<number | null> {
  const video = hiddenVideo(src);
  try {
    await wait(video, 'loadedmetadata');
    if (!Number.isFinite(video.duration)) {
      // fresh recordings don't state their length; jumping past the end reveals it
      const sought = wait(video, 'seeked');
      video.currentTime = 1e7;
      await sought;
    }
    const seconds = Number.isFinite(video.duration) ? video.duration : video.currentTime;
    return seconds > 0 && seconds < 1e6 ? seconds : null;
  } catch {
    return null;
  } finally {
    release(video);
  }
}

/** One picture from a clip as a small JPEG, or null if the browser can't make it. */
export async function readPicture(src: string, atSec: number): Promise<Blob | null> {
  const video = hiddenVideo(src);
  try {
    await wait(video, 'loadeddata');
    const sought = wait(video, 'seeked');
    video.currentTime = atSec;
    await sought;
    const canvas = document.createElement('canvas');
    const scale = Math.min(1, 720 / video.videoWidth);
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    canvas.getContext('2d')!.drawImage(video, 0, 0, canvas.width, canvas.height);
    return await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.8));
  } catch {
    return null;
  } finally {
    release(video);
  }
}

/** Small pictures spread evenly over the clip, handed over one at a time. */
export async function readFrames(src: string, seconds: number, count: number, onFrame: (url: string) => void, signal: AbortSignal) {
  const video = hiddenVideo(src);
  try {
    await wait(video, 'loadeddata');
    const canvas = document.createElement('canvas');
    canvas.height = 96;
    canvas.width = Math.round((96 * video.videoWidth) / video.videoHeight) || 54;
    for (let i = 0; i < count && !signal.aborted; i++) {
      const sought = wait(video, 'seeked');
      video.currentTime = ((i + 0.5) / count) * seconds;
      await sought;
      canvas.getContext('2d')?.drawImage(video, 0, 0, canvas.width, canvas.height);
      if (!signal.aborted) onFrame(canvas.toDataURL('image/jpeg', 0.6));
    }
  } catch {
    // no pictures: the trim bar still works
  } finally {
    release(video);
  }
}
