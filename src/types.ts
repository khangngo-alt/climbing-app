// The shape of everything the app stores. src/lib/cloudMap.ts turns these into
// database rows and back for people with an account.

export type DemoClipId = 'slab' | 'cave' | 'arete';
export type LoopId = 'warm-up' | 'send-train' | 'slab-flow';

/** A video that ships with the app (demo), a file saved on this phone, or one uploaded to your account's storage. */
export type VideoRef = (
  | { kind: 'demo'; id: DemoClipId }
  | { kind: 'saved'; name: string }
  | { kind: 'cloud'; path: string; poster?: string } // paths in storage, not links
) & {
  trim?: Trim;
  coverSec?: number; // the moment shown before the clip plays
};

/** The part of a clip to play. The file itself is never cut. */
export type Trim = { startSec: number; endSec: number };

/** A song in Apple's catalog, as search returns it. */
export type Song = {
  songId: string;
  title: string;
  artist: string;
  artworkUrl: string;
  previewUrl: string; // Apple's 30-second excerpt
  storeUrl?: string; // the song's Apple Music page
  lengthSec: number;
};

export type Music =
  | { kind: 'none' }
  | { kind: 'loop'; id: LoopId }
  // Facts about the song only, never the audio. startTimeSec counts from the start of the full song;
  // previewStartSec, from the start of Apple's excerpt, and set only if the part was picked from that.
  | ({ kind: 'song'; startTimeSec: number; durationSec: number; previewStartSec?: number } & Omit<Song, 'lengthSec'>)
  | { kind: 'tag'; title: string }; // just the song's name; we don't have the right to play it

export type ClimbStyle = 'Slab' | 'Overhang' | 'Cave' | 'Dyno' | 'Crimpy' | 'Slopers';

/** 'friends' is anyone it's shared with: with an account, that's every climber on Topout. */
export type Audience = 'friends' | 'me';

export type Attempt = {
  id: string;
  at: number;
  sent: boolean;
  video?: VideoRef;
};

export type Problem = {
  id: string;
  grade: number; // -1 = VB, 0 = V0 ... 12 = V12+
  color?: string; // hold color name
  attempts: Attempt[];
};

export type Session = {
  id: string;
  gymId: string;
  startedAt: number;
  endedAt?: number;
  problems: Problem[];
};

export type Comment = { id: string; authorId: string; text: string; at: number; likes?: string[] };

export type Post = {
  id: string;
  authorId: string;
  gymId: string;
  createdAt: number;
  grade: number;
  color?: string;
  attempts: number;
  sent: boolean; // sent in one attempt = flash
  styles?: ClimbStyle[];
  taggedIds?: string[]; // climbers who were there
  audience?: Audience; // friends, unless it says otherwise
  problemId?: string; // the log entry made along with this post
  pinnedAt?: number; // kept at the top of your profile
  caption: string;
  music: Music;
  video?: VideoRef;
  bumps: string[]; // ids of climbers who liked it
  comments: Comment[];
};

/** A gym you picked. No position: only a real place's map id. */
export type Gym = { id: string; name: string };

export type Profile = {
  name: string;
  username: string;
  bio: string;
  gymId: string;
  photo?: string; // a small square picture: a data URL, or a link once you have an account
  // shown to nobody else
  email?: string;
  phone?: string;
};

/** A post you deleted, kept for a while in case you want it back. */
export type DeletedPost = { post: Post; deletedAt: number };

export type Climber = {
  id: string;
  name: string;
  username: string;
  gymId: string;
  weekSessions: number;
  weekClimbs: number;
  hardest: number;
  photo?: string;
};

/** A group you're in. `memberIds` leaves you out. */
export type Group = { id: string; name: string; gymId: string; code: string; memberIds: string[]; mine: boolean; isPublic?: boolean };

/** A climb you started adding but haven't posted. */
export type SavedDraft = {
  id: string;
  savedAt: number;
  video?: VideoRef;
  grade: number;
  color?: string;
  sent: boolean;
  attempts: number;
  styles: ClimbStyle[];
  music: Music;
  songLengthSec?: number; // so the song picker can reopen where you left it
  caption: string;
  gymId: string;
  taggedIds?: string[];
  audience?: Audience;
  logged: boolean; // its attempts are already in the log
};

/** One message between you and `withId`. A sent climb that's gone keeps `hasClimb` but has no `climbId`. */
export type Message = { id: string; withId: string; mine: boolean; text: string; hasClimb?: true; climbId?: string; at: number };

/** How far you've read a conversation, and up to when you deleted it. */
export type Chat = { withId: string; readAt?: number; clearedAt?: number };

export type AppState = {
  version: 1;
  profile: Profile | null;
  sessions: Session[];
  activeSessionId: string | null;
  posts: Post[];
  blockedIds: string[];
  reportedPostIds: string[];
  // added later: parseState fills these in for data saved before they existed
  friendIds: string[];
  groups: Group[];
  drafts: SavedDraft[];
  savedSongs: Song[];
  gyms: Gym[];
  trash: DeletedPost[];
  people: Climber[]; // real climbers this account has come across; empty in the demo
  publicGroups: Group[]; // likewise
  notInFeed: string[]; // posts loaded for the Gyms page or a message, which are too old for For You
  messages: Message[]; // in no particular order
  chats: Chat[];
  acceptedIds: string[]; // people whose messages you accepted
  openTo: string[]; // people who added or accepted you, so you can write to them freely
  reportedMessageIds: string[];
  signedOut: boolean; // demo only: everything stays on the phone; you just see the welcome screen
};
