import { useEffect, useState } from 'react';

import { DEMO_CLIPS } from '../data/media';
import { fileLink, latestClip, readyLink } from '../lib/cloudClips';
import { getVideoUri } from '../lib/videoStore';
import type { VideoRef } from '../types';

/** Looks up where a clip lives. `undefined` = still looking, `null` = gone. */
export function useVideoSource(video: VideoRef | undefined): string | null | undefined {
  const clip = video && latestClip(video);
  const name = clip?.kind === 'saved' ? clip.name : null;
  const path = clip?.kind === 'cloud' ? clip.path : null;
  const [found, setFound] = useState<{ key: string; uri: string | null } | null>(null);
  const key = name ?? path;

  useEffect(() => {
    if (!key) return;
    let current = true;
    (name ? getVideoUri(name) : fileLink(key))
      .catch(() => null)
      .then((uri) => current && setFound({ key, uri }));
    return () => {
      current = false;
    };
  }, [key, name]);

  if (!clip) return null;
  if (clip.kind === 'demo') return DEMO_CLIPS[clip.id].video;
  if (found && found.key === key) return found.uri;
  return path ? (readyLink(path) ?? undefined) : undefined;
}
