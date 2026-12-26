// Which tab is showing and what's open on top of it. Deliberately tiny: you can
// read all of the app's navigation in one screenful.
import { createContext, useContext, useState, type ReactNode } from 'react';

import type { VideoRef } from '../types';

export type Tab = 'feed' | 'gym' | 'climb' | 'log' | 'me';
export type FeedScope = 'gym' | 'all';

export type Draft = {
  video?: VideoRef;
  grade: number;
  color: string;
  attempts: number;
  sent: boolean;
  gymId: string;
};

export type Overlay =
  | { kind: 'record'; problemId: string }
  | { kind: 'compose'; draft: Draft }
  | { kind: 'comments'; postId: string }
  | { kind: 'watch'; video: VideoRef; title: string };

type Nav = {
  tab: Tab;
  goTo: (tab: Tab) => void;
  overlay: Overlay | null;
  open: (overlay: Overlay) => void;
  close: () => void;
  feedScope: FeedScope;
  setFeedScope: (scope: FeedScope) => void;
  /** id of the one clip currently playing */
  activeClip: string | null;
  setActiveClip: (id: string | null) => void;
};

const NavContext = createContext<Nav | null>(null);

export function NavProvider({ initialTab, children }: { initialTab: Tab; children: ReactNode }) {
  const [tab, setTab] = useState<Tab>(initialTab);
  const [overlay, setOverlay] = useState<Overlay | null>(null);
  const [feedScope, setFeedScope] = useState<FeedScope>('gym');
  const [activeClip, setActiveClip] = useState<string | null>(null);

  const nav: Nav = {
    tab,
    goTo: (next) => {
      setActiveClip(null);
      setOverlay(null);
      setTab(next);
    },
    overlay,
    open: (next) => {
      setActiveClip(null); // stop whatever was playing underneath
      setOverlay(next);
    },
    close: () => setOverlay(null),
    feedScope,
    setFeedScope,
    activeClip,
    setActiveClip,
  };
  return <NavContext.Provider value={nav}>{children}</NavContext.Provider>;
}

export function useNav(): Nav {
  const nav = useContext(NavContext);
  if (!nav) throw new Error('useNav must be used inside NavProvider');
  return nav;
}
