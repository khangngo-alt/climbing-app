// The shape of everything the app stores. When you add a backend later,
// these types map almost one-to-one onto database tables.

export type DemoClipId = 'slab' | 'cave' | 'arete';
export type LoopId = 'warm-up' | 'send-train' | 'slab-flow';

/** A video is either one that ships with the app (demo) or a file saved on this phone. */
export type VideoRef = { kind: 'demo'; id: DemoClipId } | { kind: 'saved'; name: string };

export type Music =
  | { kind: 'none' }
  | { kind: 'loop'; id: LoopId }
  | { kind: 'tag'; title: string }; // just the song's name; we don't have the right to play it

export type Attempt = {
  id: string;
  at: number;
  sent: boolean;
  video?: VideoRef;
};

export type Problem = {
  id: string;
  grade: number; // 0 = V0 ... 10 = V10+
  color: string; // hold color name
  attempts: Attempt[];
};

export type Session = {
  id: string;
  gymId: string;
  startedAt: number;
  endedAt?: number;
  problems: Problem[];
};

export type Comment = { id: string; authorId: string; text: string; at: number };

export type Post = {
  id: string;
  authorId: string;
  gymId: string;
  createdAt: number;
  grade: number;
  color: string;
  attempts: number;
  sent: boolean;
  caption: string;
  music: Music;
  video?: VideoRef;
  bumps: string[]; // ids of climbers who fist-bumped
  comments: Comment[];
};

export type Profile = { name: string; gymId: string };

export type AppState = {
  version: 1;
  profile: Profile | null;
  sessions: Session[];
  activeSessionId: string | null;
  posts: Post[];
  blockedIds: string[];
  reportedPostIds: string[];
};
