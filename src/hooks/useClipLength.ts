import { useEffect, useState } from 'react';

import { readDuration } from '../lib/videoInfo';

/** How long a clip is in seconds. `undefined` = still reading, `null` = can't tell. */
export function useClipLength(src: string | null | undefined): number | null | undefined {
  const [read, setRead] = useState<{ src: string; seconds: number | null } | null>(null);
  useEffect(() => {
    if (!src) return;
    let current = true;
    void readDuration(src).then((seconds) => current && setRead({ src, seconds }));
    return () => {
      current = false;
    };
  }, [src]);
  return read && read.src === src ? read.seconds : undefined;
}
