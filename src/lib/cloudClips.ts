// Clips and pictures in Supabase Storage. Clips are private files: the app asks for links
// that expire, and only gets them for posts it's allowed to see.
import type { VideoRef } from '../types';
import { client } from './supabase';
import { readPicture } from './videoInfo';
import { getVideoBlob, getVideoUri, takeVideoUri } from './videoStore';

const CLIPS = 'climb-videos';
const AVATARS = 'avatars';
const LINK_HOURS = 6;

const links = new Map<string, { url: string; until: number }>();
const uploads = new Map<string, { path: string; poster?: string }>();

// ------------------------------------------------------------------ links

/** A link we already have, if it's still good. */
export function readyLink(path: string): string | null {
  const link = links.get(path);
  return link && link.until > Date.now() ? link.url : null;
}

let asking: { paths: Set<string>; answer: Promise<void> } | null = null;

/** A link to a file, or null if there's no such file for you. Links asked for together are fetched together. */
export async function fileLink(path: string): Promise<string | null> {
  const ready = readyLink(path);
  if (ready) return ready;
  if (!asking) {
    const paths = new Set<string>();
    const answer = new Promise((resolve) => setTimeout(resolve, 20)).then(async () => {
      asking = null;
      const { data } = await client().storage.from(CLIPS).createSignedUrls([...paths], LINK_HOURS * 3600);
      const until = Date.now() + (LINK_HOURS - 1) * 3600_000;
      data?.forEach((d) => d.path && d.signedUrl && links.set(d.path, { url: d.signedUrl, until }));
    });
    asking = { paths, answer };
  }
  const { paths, answer } = asking;
  paths.add(path);
  await answer.catch(() => {});
  return readyLink(path);
}

export const avatarLink = (path: string) => client().storage.from(AVATARS).getPublicUrl(path).data.publicUrl;

// ------------------------------------------------------------------ uploading

export class UploadProblem extends Error {
  readonly why: 'offline' | 'too-big' | 'refused' | 'gone';
  constructor(why: UploadProblem['why']) {
    super(why);
    this.why = why;
  }
}

async function send(bucket: string, path: string, file: Blob, contentType: string) {
  const { error } = await client().storage.from(bucket).upload(path, file, { contentType, upsert: true, cacheControl: '31536000' });
  if (!error) return;
  const { status, statusCode } = error as { status?: number; statusCode?: string };
  if (status === undefined) throw new UploadProblem('offline'); // no answer at all
  throw new UploadProblem(statusCode === '413' || status === 413 ? 'too-big' : 'refused');
}

/** Upload a clip that's on this phone, with a picture to show before it plays. */
export async function uploadClip(uid: string, video: VideoRef & { kind: 'saved' }): Promise<{ path: string; poster?: string }> {
  const blob = await getVideoBlob(video.name);
  const local = await getVideoUri(video.name);
  if (!blob || !local) throw new UploadProblem('gone');
  const type = blob.type.split(';')[0] || 'video/mp4'; // recordings add codec details that storage doesn't take
  const ending = type === 'video/quicktime' ? 'mov' : type === 'video/webm' ? 'webm' : 'mp4';
  const path = `${uid}/${video.name}.${ending}`;
  await send(CLIPS, path, blob, type);

  let poster: string | undefined;
  const picture = await readPicture(local, video.coverSec ?? (video.trim?.startSec ?? 0) + 0.1);
  if (picture) {
    const at = `${uid}/${video.name}.jpg`;
    // a clip without its picture still works
    poster = await send(CLIPS, at, picture, 'image/jpeg').then(() => at, () => undefined);
  }

  // keep playing the copy we already have, rather than downloading it straight back
  const url = takeVideoUri(video.name);
  if (url) links.set(path, { url, until: Infinity });
  const done = { path, ...(poster && { poster }) };
  uploads.set(video.name, done);
  return done;
}

/** A screen may have been open on a clip since before it was uploaded: point it at the uploaded copy. */
export function latestClip(video: VideoRef): VideoRef {
  const done = video.kind === 'saved' ? uploads.get(video.name) : undefined;
  return done ? { kind: 'cloud', ...done, ...(video.trim && { trim: video.trim }), ...(video.coverSec !== undefined && { coverSec: video.coverSec }) } : video;
}

export async function uploadAvatar(uid: string, dataUrl: string): Promise<string> {
  const path = `${uid}/${Date.now()}.jpg`;
  await send(AVATARS, path, await (await fetch(dataUrl)).blob(), 'image/jpeg');
  return path;
}

// ------------------------------------------------------------------ deleting

export async function removeFiles(paths: string[]) {
  await client().storage.from(CLIPS).remove(paths);
}

/** Every file you own, for deleting your account. Throws rather than leaving some behind. */
export async function removeEverything(uid: string) {
  for (const bucket of [CLIPS, AVATARS]) {
    for (;;) {
      const { data, error } = await client().storage.from(bucket).list(uid, { limit: 100 });
      if (error) throw error;
      if (data.length === 0) break;
      const { data: gone, error: refused } = await client().storage.from(bucket).remove(data.map((f) => `${uid}/${f.name}`));
      if (refused || gone.length === 0) throw refused ?? new Error('Files could not be deleted');
    }
  }
}

/** Keep only the newest picture. */
export async function removeOldAvatars(uid: string, keep: string | null) {
  const { data } = await client().storage.from(AVATARS).list(uid, { limit: 100 });
  const old = (data ?? []).map((f) => `${uid}/${f.name}`).filter((path) => path !== keep);
  if (old.length > 0) await client().storage.from(AVATARS).remove(old);
}
