import { useEffect, useRef } from 'react';

import { mostVisible } from '../lib/logic';
import { useNav } from '../lib/nav';

/**
 * Plays whichever clip is most on screen, and nothing when none is. Put the ref around
 * the list; `listKey` must change when the list does.
 */
export function useActivePost(listKey: string) {
  const list = useRef<HTMLDivElement>(null);
  const { overlay, setActiveClip } = useNav();
  const covered = overlay !== null;

  useEffect(() => {
    // nav stops the clip when something opens on top; watching again on close restarts it
    if (covered || !list.current) return;
    const ratios = new Map<string, number>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) ratios.set((entry.target as HTMLElement).dataset.clip!, entry.intersectionRatio);
        setActiveClip(mostVisible(ratios));
      },
      { threshold: [0, 0.2, 0.4, 0.6, 0.7, 0.8, 0.9, 1] },
    );
    for (const clip of list.current.querySelectorAll<HTMLElement>('[data-clip]')) {
      ratios.set(clip.dataset.clip!, 0); // in page order, so the top clip wins a tie
      observer.observe(clip);
    }
    return () => observer.disconnect();
    // setActiveClip is a state setter, so it never changes
  }, [covered, listKey, setActiveClip]);

  return list;
}
