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
export type SheetName = 'friends' | 'people' | 'createGroup' | 'joinGroup' | 'findGroups' | 'drafts' | 'newChat';

/** One of your posts or drafts, filling the screen. `single`: just this post, by anyone, as opened from a message. */
type ClimbOverlay = { kind: 'climb'; id: string; single?: true };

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
  | { kind: 'messages' }
  | { kind: 'chat'; withId: string }
  | { kind: 'sendClimb'; postId: string }
  | ClimbOverlay;

/** What's open after opening `next`. Most things replace what was there; a few go on top and come back to it. */
function opened(stack: Overlay[], next: Overlay): Overlay[] {
  const top = stack.at(-1);
  if (next.kind === 'chat') {
    const already = stack.findIndex((o) => o.kind === 'chat' && o.withId === next.withId);
    if (already >= 0) return stack.slice(0, already + 1);
    return [...(top?.kind === 'sheet' && top.name === 'newChat' ? stack.slice(0, -1) : stack), next];
  }
  const staysUnder =
    (top?.kind === 'climb' && ['comments', 'details', 'sendClimb'].includes(next.kind)) ||
    (top?.kind === 'chat' && next.kind === 'climb') ||
    (top?.kind === 'messages' && next.kind === 'sheet');
  return staysUnder ? [...stack, next] : [next];
}

type Nav = {
  tab: Tab;
  goTo: (tab: Tab) => void;
  /** which page the Me tab shows; remembered while you visit other tabs */
  hubSection: HubSection;
  /** go to the Me tab, on this page */
  openHub: (section: HubSection) => void;
  overlay: Overlay | null;
  /** everything open, `overlay` last; closing goes back one */
  stack: Overlay[];
  open: (overlay: Overlay) => void;
  close: () => void;
  /** swap the open climb for another, as swiping does */
  showClimb: (id: string) => void;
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
  const [stack, setStack] = useState<Overlay[]>([]);
  const overlay = stack.at(-1) ?? null;
  const [feedTab, setFeedTab] = useState<FeedTab>('friends');
  const [activeClip, setActiveClip] = useState<string | null>(null);

  const goTo = (next: Tab) => {
    setActiveClip(null);
    setStack([]);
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
    stack,
    open: (next) => {
      setActiveClip(null); // stop whatever was playing underneath
      setStack(opened(stack, next));
    },
    close: () => {
      setActiveClip(null);
      setStack(overlay?.kind === 'editProfile' && overlay.fromSettings ? [{ kind: 'settings' }] : stack.slice(0, -1));
    },
    showClimb: (id) => setStack([...stack.slice(0, -1), { kind: 'climb', id }]),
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
