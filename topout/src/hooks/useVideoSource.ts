import { useEffect, useState } from 'react';

import { DEMO_CLIPS } from '../data/media';
import { getVideoUri } from '../lib/videoStore';
import type { VideoRef } from '../types';

/** Looks up where a clip lives. `undefined` = still looking, `null` = gone. */
export function useVideoSource(video: VideoRef | undefined): string | null | undefined {
  const name = video?.kind === 'saved' ? video.name : null;
  const [saved, setSaved] = useState<{ name: string; uri: string | null } | null>(null);

  useEffect(() => {
    if (!name) return;
    let current = true;
    getVideoUri(name)
      .catch(() => null)
      .then((uri) => current && setSaved({ name, uri }));
    return () => {
      current = false;
    };
  }, [name]);

  if (!video) return null;
  if (video.kind === 'demo') return DEMO_CLIPS[video.id].video;
  return saved && saved.name === name ? saved.uri : undefined;
}
