// Which tab is showing and what's open on top of it. Deliberately tiny: you can
// read all of the app's navigation in one screenful.
import { createContext, useContext, useState, type ReactNode } from 'react';

import type { Audience, ClimbStyle, Music, Trim, VideoRef } from '../types';

export type Tab = 'feed' | 'climb' | 'me';
/** The pages inside the Me tab. */
export type HubSection = 'me' | 'log' | 'gym';
/** The pages inside the feed. */
export type FeedTab = 'friends' | 'groups' | 'gyms';

/** A clip on its way into a post: a new file that isn't saved yet, or one we already have. */
export type DraftClip = { kind: 'file'; blob: Blob; trim?: Trim; coverSec?: number } | { kind: 'ref'; video: VideoRef };

export type Draft = {
  clip?: DraftClip;
  grade: number;
  color?: string;
  attempts: number;
  sent: boolean;
  gymId: string;
  /** already in the log, so posting shouldn't log it again */
  logged: boolean;
  // only when reopening something: a saved draft, or a post to edit
  draftId?: string;
  postId?: string;
  taggedIds?: string[];
  audience?: Audience;
  styles?: ClimbStyle[];
  music?: Music;
  songLengthSec?: number;
  caption?: string;
};

/** Panels that slide up over a tab, which stays visible behind them. */
export type SheetName = 'friends' | 'people' | 'createGroup' | 'joinGroup' | 'findGroups' | 'drafts';

/** One of your posts or drafts, filling the screen. */
type ClimbOverlay = { kind: 'climb'; id: string };

export type Overlay =
  | { kind: 'record'; problemId: string }
  | { kind: 'capture' }
  | { kind: 'details'; draft: Draft }
  | { kind: 'comments'; postId: string }
  | { kind: 'settings' }
  | { kind: 'editProfile'; fromSettings?: boolean }
  | { kind: 'sheet'; name: SheetName }
  | { kind: 'group'; groupId: string }
  | { kind: 'watch'; video: VideoRef; title: string }
  | ClimbOverlay;

type Nav = {
  tab: Tab;
  goTo: (tab: Tab) => void;
  /** which page the Me tab shows; remembered while you visit other tabs */
  hubSection: HubSection;
  /** go to the Me tab, on this page */
  openHub: (section: HubSection) => void;
  overlay: Overlay | null;
  /** the climb that comments or the editor were opened from; closing them goes back to it */
  under: ClimbOverlay | null;
  open: (overlay: Overlay) => void;
  close: () => void;
  feedTab: FeedTab;
  /** go to the feed, on this page */
  openFeed: (page: FeedTab) => void;
  /** id of the one clip currently playing */
  activeClip: string | null;
  setActiveClip: (id: string | null) => void;
};

const NavContext = createContext<Nav | null>(null);

export function NavProvider({ initialTab, children }: { initialTab: Tab; children: ReactNode }) {
  const [tab, setTab] = useState<Tab>(initialTab);
  const [hubSection, setHubSection] = useState<HubSection>('me');
  const [overlay, setOverlay] = useState<Overlay | null>(null);
  const [under, setUnder] = useState<ClimbOverlay | null>(null);
  const [feedTab, setFeedTab] = useState<FeedTab>('friends');
  const [activeClip, setActiveClip] = useState<string | null>(null);

  const goTo = (next: Tab) => {
    setActiveClip(null);
    setOverlay(null);
    setUnder(null);
    setTab(next);
  };

  const nav: Nav = {
    tab,
    goTo,
    hubSection,
    openHub: (section) => {
      setHubSection(section);
      goTo('me');
    },
    overlay,
    under,
    open: (next) => {
      setActiveClip(null); // stop whatever was playing underneath
      setUnder(overlay?.kind === 'climb' && (next.kind === 'comments' || next.kind === 'details') ? overlay : null);
      setOverlay(next);
    },
    close: () => {
      setOverlay(overlay?.kind === 'editProfile' && overlay.fromSettings ? { kind: 'settings' } : under);
      setUnder(null);
    },
    feedTab,
    openFeed: (page) => {
      setFeedTab(page);
      goTo('feed');
    },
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
