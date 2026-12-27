// Translates between the app's data and the database in supabase/schema.sql.
// Pure, like logic.ts: type-only imports, so tests can load it directly.
//
// In the app you are always 'me'; in the database you're your account's id. That swap
// happens here and nowhere else. So does 'friends' <-> 'everyone' for who sees a post.
import type {
  AppState,
  Chat,
  Climber,
  ClimbStyle,
  DemoClipId,
  Group,
  Gym,
  LoopId,
  Message,
  Music,
  Post,
  Problem,
  Profile,
  SavedDraft,
  Session,
  Song,
  VideoRef,
} from '../types';
import type { CloudData } from './logic';

const ME = 'me';

// ------------------------------------------------------------------ rows

export type ProfileRow = {
  id: string;
  username: string;
  full_name: string;
  bio: string;
  avatar_url: string | null;
  home_gym: string | null;
  email?: string | null; // only on your own
  phone?: string | null;
};

export type ClimbRow = {
  id: string;
  user_id: string;
  video_url: string | null;
  thumbnail_url: string | null;
  v_grade: number;
  hold_color: string | null;
  attempts: number;
  outcome: 'flash' | 'send' | 'attempt';
  style_tags: string[];
  gym_name: string | null;
  caption: string;
  music_kind: Music['kind'];
  song_id: string | null;
  song_title: string | null;
  song_artist: string | null;
  song_artwork_url: string | null;
  song_preview_url: string | null;
  song_store_url: string | null;
  song_start_sec: number | null;
  song_duration_sec: number | null;
  song_length_sec: number | null;
  song_preview_start_sec: number | null;
  trim_start_sec: number | null;
  trim_end_sec: number | null;
  cover_sec: number | null;
  tagged_ids: string[];
  audience: 'everyone' | 'me';
  problem_id: string | null;
  pinned_at: string | null;
  logged: boolean;
  is_draft: boolean;
  deleted_at: string | null;
  created_at: string;
};

export type FeedRow = ClimbRow & {
  likes: { user_id: string }[];
  comments: { id: string; user_id: string; text: string; created_at: string }[];
};

export type SessionRow = { id: string; user_id: string; gym_name: string | null; started_at: string; ended_at: string | null; problems: Problem[] };
export type SongRow = { song_id: string; title: string; artist: string; artwork_url: string | null; preview_url: string; store_url: string | null; length_sec: number; created_at?: string };
export type GroupRow = { id: string; name: string; invite_code: string; home_gym: string | null; is_public: boolean; created_by: string; group_members: { user_id: string }[] };
export type MessageRow = { id: string; sender_id: string; recipient_id: string; text: string; has_climb: boolean; climb_id: string | null; created_at: string };
export type AcceptRow = { user_id: string; other_id: string };
export type ReadRow = { other_id: string; read_at: string | null; cleared_at: string | null };
/** A shared climb from this week, for counting. */
export type WeekRow = { user_id: string; v_grade: number; outcome: string; created_at: string };

const iso = (ms: number) => new Date(ms).toISOString();
const ms = (text: string) => Date.parse(text);
/** Leave out what the database left empty. */
const given = <T extends object>(values: T) =>
  Object.fromEntries(Object.entries(values).filter(([, v]) => v !== null && v !== undefined)) as { [K in keyof T]?: NonNullable<T[K]> };

// ------------------------------------------------------------------ gyms
// The database stores a gym's name. The app uses ids, so the same name always gets the same id here.

export type GymBook = { idOf: (name: string | null) => string; gyms: Gym[] };

export function gymBook(known: Gym[]): GymBook {
  const gyms = [...known];
  return {
    gyms,
    idOf: (name) => {
      if (!name) return '';
      const key = name.toLowerCase();
      const found = gyms.find((g) => g.name.toLowerCase() === key);
      if (found) return found.id;
      gyms.push({ id: `typed-${key}`, name });
      return `typed-${key}`;
    },
  };
}

const gymNameOf = (state: AppState, id: string): string | null => state.gyms.find((g) => g.id === id)?.name ?? null;

// ------------------------------------------------------------------ climbs

function videoColumns(video?: VideoRef) {
  return {
    // a clip that's only on this phone so far has no place in the database yet
    video_url: video?.kind === 'cloud' ? video.path : video?.kind === 'demo' ? `demo/${video.id}` : null,
    thumbnail_url: (video?.kind === 'cloud' && video.poster) || null,
    trim_start_sec: video?.trim?.startSec ?? null,
    trim_end_sec: video?.trim?.endSec ?? null,
    cover_sec: video?.coverSec ?? null,
  };
}

function videoFrom(row: ClimbRow): VideoRef | undefined {
  if (!row.video_url) return undefined;
  const cut = {
    ...(row.trim_start_sec !== null && row.trim_end_sec !== null && { trim: { startSec: row.trim_start_sec, endSec: row.trim_end_sec } }),
    ...(row.cover_sec !== null && { coverSec: row.cover_sec }),
  };
  if (row.video_url.startsWith('demo/')) return { kind: 'demo', id: row.video_url.slice(5) as DemoClipId, ...cut };
  return { kind: 'cloud', path: row.video_url, ...(row.thumbnail_url && { poster: row.thumbnail_url }), ...cut };
}

function musicColumns(music: Music, songLengthSec?: number) {
  const song = music.kind === 'song' ? music : null;
  return {
    music_kind: music.kind,
    song_id: song?.songId ?? (music.kind === 'loop' ? music.id : null),
    song_title: song?.title ?? (music.kind === 'tag' ? music.title : null),
    song_artist: song?.artist ?? null,
    song_artwork_url: song?.artworkUrl ?? null,
    song_preview_url: song?.previewUrl ?? null,
    song_store_url: song?.storeUrl ?? null,
    song_start_sec: song?.startTimeSec ?? null,
    song_duration_sec: song?.durationSec ?? null,
    song_length_sec: (song && songLengthSec) ?? null,
    song_preview_start_sec: song?.previewStartSec ?? null,
  };
}

function musicFrom(row: ClimbRow): Music {
  if (row.music_kind === 'loop') return { kind: 'loop', id: row.song_id as LoopId };
  if (row.music_kind === 'tag') return { kind: 'tag', title: row.song_title ?? '' };
  if (row.music_kind !== 'song') return { kind: 'none' };
  return {
    kind: 'song',
    songId: row.song_id ?? '',
    title: row.song_title ?? '',
    artist: row.song_artist ?? '',
    artworkUrl: row.song_artwork_url ?? '',
    previewUrl: row.song_preview_url ?? '',
    ...(row.song_store_url && { storeUrl: row.song_store_url }),
    startTimeSec: row.song_start_sec ?? 0,
    durationSec: row.song_duration_sec ?? 30,
    ...given({ previewStartSec: row.song_preview_start_sec }),
  };
}

type Climb = Pick<Post, 'id' | 'gymId' | 'grade' | 'color' | 'attempts' | 'sent' | 'styles' | 'taggedIds' | 'audience' | 'caption' | 'music' | 'video'>;

function climbColumns(climb: Climb, uid: string, state: AppState) {
  return {
    id: climb.id,
    user_id: uid,
    ...videoColumns(climb.video),
    v_grade: climb.grade,
    hold_color: climb.color ?? null,
    attempts: climb.attempts,
    outcome: !climb.sent ? ('attempt' as const) : climb.attempts === 1 ? ('flash' as const) : ('send' as const),
    style_tags: climb.styles ?? [],
    gym_name: gymNameOf(state, climb.gymId),
    caption: climb.caption,
    tagged_ids: climb.taggedIds ?? [],
    audience: climb.audience === 'me' ? ('me' as const) : ('everyone' as const),
  };
}

export function postRow(post: Post, uid: string, state: AppState, deletedAt?: number): ClimbRow {
  return {
    ...climbColumns(post, uid, state),
    ...musicColumns(post.music),
    problem_id: post.problemId ?? null,
    pinned_at: post.pinnedAt === undefined ? null : iso(post.pinnedAt),
    logged: false,
    is_draft: false,
    deleted_at: deletedAt === undefined ? null : iso(deletedAt),
    created_at: iso(post.createdAt),
  };
}

export function draftRow(draft: SavedDraft, uid: string, state: AppState): ClimbRow {
  return {
    ...climbColumns(draft, uid, state),
    ...musicColumns(draft.music, draft.songLengthSec),
    problem_id: null,
    pinned_at: null,
    logged: draft.logged,
    is_draft: true,
    deleted_at: null,
    created_at: iso(draft.savedAt),
  };
}

const sharedFields = (row: ClimbRow, gyms: GymBook) => ({
  id: row.id,
  gymId: gyms.idOf(row.gym_name),
  grade: row.v_grade,
  ...(row.hold_color && { color: row.hold_color }),
  attempts: row.attempts,
  sent: row.outcome !== 'attempt',
  styles: row.style_tags as ClimbStyle[],
  taggedIds: row.tagged_ids,
  audience: row.audience === 'me' ? ('me' as const) : ('friends' as const),
  caption: row.caption,
  music: musicFrom(row),
  ...given({ video: videoFrom(row) }),
});

export function postFrom(row: FeedRow, uid: string, gyms: GymBook, hiddenComments: ReadonlySet<string> = new Set()): Post {
  const who = (id: string) => (id === uid ? ME : id);
  return {
    ...sharedFields(row, gyms),
    authorId: who(row.user_id),
    createdAt: ms(row.created_at),
    ...(row.problem_id && { problemId: row.problem_id }),
    ...(row.pinned_at && { pinnedAt: ms(row.pinned_at) }),
    bumps: row.likes.map((l) => who(l.user_id)),
    comments: row.comments
      .filter((c) => !hiddenComments.has(c.id))
      .map((c) => ({ id: c.id, authorId: who(c.user_id), text: c.text, at: ms(c.created_at) }))
      .sort((a, b) => a.at - b.at),
  };
}

export function draftFrom(row: ClimbRow, gyms: GymBook): SavedDraft {
  return {
    ...sharedFields(row, gyms),
    savedAt: ms(row.created_at),
    logged: row.logged,
    ...given({ songLengthSec: row.song_length_sec }),
  };
}

// ------------------------------------------------------------------ everything else

export function profileFrom(row: ProfileRow, gyms: GymBook, photoLink: (path: string) => string): Profile {
  return {
    name: row.full_name,
    username: row.username,
    bio: row.bio,
    gymId: gyms.idOf(row.home_gym),
    ...given({ photo: row.avatar_url && photoLink(row.avatar_url), email: row.email, phone: row.phone }),
  };
}

/** The profile's columns, apart from the picture, which is a file. */
export function profileColumns(profile: Profile, state: AppState) {
  return {
    username: profile.username,
    full_name: profile.name,
    bio: profile.bio,
    home_gym: gymNameOf(state, profile.gymId),
    email: profile.email ?? null,
    phone: profile.phone ?? null,
  };
}

/** Other people. Their week is counted from what they've shared, because logs are private. */
export function climberFrom(row: ProfileRow, gyms: GymBook, week: WeekRow[], photoLink: (path: string) => string): Climber {
  const climbs = week.filter((w) => w.user_id === row.id);
  return {
    id: row.id,
    name: row.full_name,
    username: row.username,
    gymId: gyms.idOf(row.home_gym),
    weekClimbs: climbs.length,
    weekSessions: new Set(climbs.map((w) => new Date(w.created_at).toDateString())).size,
    hardest: climbs.reduce((top, w) => (w.outcome === 'attempt' ? top : Math.max(top, w.v_grade)), -1),
    ...given({ photo: row.avatar_url && photoLink(row.avatar_url) }),
  };
}

export function sessionRow(session: Session, uid: string, state: AppState): SessionRow {
  return {
    id: session.id,
    user_id: uid,
    gym_name: gymNameOf(state, session.gymId),
    started_at: iso(session.startedAt),
    ended_at: session.endedAt === undefined ? null : iso(session.endedAt),
    problems: session.problems,
  };
}

export function sessionFrom(row: SessionRow, gyms: GymBook): Session {
  return {
    id: row.id,
    gymId: gyms.idOf(row.gym_name),
    startedAt: ms(row.started_at),
    ...(row.ended_at && { endedAt: ms(row.ended_at) }),
    problems: row.problems,
  };
}

export function songRow(song: Song, uid: string) {
  return {
    user_id: uid,
    song_id: song.songId,
    title: song.title,
    artist: song.artist,
    artwork_url: song.artworkUrl,
    preview_url: song.previewUrl,
    store_url: song.storeUrl ?? null,
    length_sec: song.lengthSec,
  };
}

export function songFrom(row: SongRow): Song {
  return {
    songId: row.song_id,
    title: row.title,
    artist: row.artist,
    artworkUrl: row.artwork_url ?? '',
    previewUrl: row.preview_url,
    ...given({ storeUrl: row.store_url }),
    lengthSec: row.length_sec,
  };
}

export function groupFrom(row: GroupRow, uid: string, gyms: GymBook): Group {
  return {
    id: row.id,
    name: row.name,
    gymId: gyms.idOf(row.home_gym),
    code: row.invite_code,
    memberIds: row.group_members.map((m) => m.user_id).filter((id) => id !== uid),
    mine: row.created_by === uid,
    isPublic: row.is_public,
  };
}

export function messageFrom(row: MessageRow, uid: string): Message {
  const mine = row.sender_id === uid;
  return {
    id: row.id,
    withId: mine ? row.recipient_id : row.sender_id,
    mine,
    text: row.text,
    ...(row.has_climb && { hasClimb: true as const }),
    ...given({ climbId: row.climb_id }),
    at: ms(row.created_at),
  };
}

/** Without a time: the server sets that itself. */
export function messageRow(message: Message, uid: string) {
  const { id, withId, text, hasClimb = false, climbId = null } = message;
  return { id, sender_id: uid, recipient_id: withId, text, has_climb: hasClimb, climb_id: climbId };
}

const chatFrom = (row: ReadRow): Chat => ({
  withId: row.other_id,
  ...given({ readAt: row.read_at ? ms(row.read_at) : null, clearedAt: row.cleared_at ? ms(row.cleared_at) : null }),
});

// ------------------------------------------------------------------ the whole account

/** Everything fetched for one account, before translation. */
export type Fetched = {
  profile: ProfileRow;
  climbs: FeedRow[]; // yours (with drafts and deleted ones) and other people's shared ones
  extra: FeedRow[]; // other posts, for the Gyms page and in messages; may repeat the ones above
  messages: MessageRow[];
  accepts: AcceptRow[]; // by you and of you
  reads: ReadRow[];
  followers: string[];
  sessions: SessionRow[];
  songs: SongRow[];
  following: string[];
  blocked: string[];
  reports: { climb_id: string | null; comment_id: string | null; message_id?: string | null }[];
  groups: GroupRow[];
  publicGroups: GroupRow[];
  people: ProfileRow[];
  week: WeekRow[];
};

/** Everyone whose name could show up somewhere, so their profiles can be fetched. */
export function peopleIn(data: Pick<Fetched, 'climbs' | 'extra' | 'messages' | 'following' | 'blocked' | 'groups' | 'publicGroups'>, uid: string): string[] {
  const ids = new Set([
    ...data.following,
    ...data.blocked,
    ...[...data.groups, ...data.publicGroups].flatMap((g) => g.group_members.map((m) => m.user_id)),
    ...data.messages.flatMap((m) => [m.sender_id, m.recipient_id]),
    ...[...data.climbs, ...data.extra].flatMap((c) => [c.user_id, ...c.tagged_ids, ...c.likes.map((l) => l.user_id), ...c.comments.map((x) => x.user_id)]),
  ]);
  ids.delete(uid);
  return [...ids];
}

export function cloudData(data: Fetched, uid: string, known: Gym[], photoLink: (path: string) => string): CloudData {
  const gyms = gymBook(known);
  const hiddenComments = new Set(data.reports.flatMap((r) => (r.comment_id ? [r.comment_id] : [])));
  const post = (row: FeedRow) => postFrom(row, uid, gyms, hiddenComments);
  const inFeed = new Set(data.climbs.map((c) => c.id));
  const extra = [...new Map(data.extra.filter((c) => !inFeed.has(c.id)).map((c) => [c.id, c])).values()];
  const published = [...data.climbs, ...extra].filter((c) => !c.is_draft);
  const sessions = data.sessions.map((s) => sessionFrom(s, gyms)).sort((a, b) => b.startedAt - a.startedAt);
  const rest = {
    profile: profileFrom(data.profile, gyms, photoLink),
    posts: published.filter((c) => !c.deleted_at).map(post).sort((a, b) => b.createdAt - a.createdAt),
    trash: published
      .flatMap((c) => (c.deleted_at ? [{ post: post(c), deletedAt: ms(c.deleted_at) }] : []))
      .sort((a, b) => b.deletedAt - a.deletedAt),
    drafts: data.climbs.filter((c) => c.is_draft).map((c) => draftFrom(c, gyms)).sort((a, b) => b.savedAt - a.savedAt),
    sessions,
    activeSessionId: sessions.find((s) => s.endedAt === undefined)?.id ?? null,
    savedSongs: data.songs.map(songFrom),
    friendIds: data.following,
    blockedIds: data.blocked,
    reportedPostIds: data.reports.flatMap((r) => (r.climb_id ? [r.climb_id] : [])),
    groups: data.groups.map((g) => groupFrom(g, uid, gyms)),
    publicGroups: data.publicGroups.map((g) => groupFrom(g, uid, gyms)),
    notInFeed: extra.map((c) => c.id),
    messages: data.messages.map((m) => messageFrom(m, uid)),
    chats: data.reads.map(chatFrom),
    acceptedIds: data.accepts.filter((a) => a.user_id === uid).map((a) => a.other_id),
    openTo: [...new Set([...data.followers, ...data.accepts.filter((a) => a.other_id === uid).map((a) => a.user_id)])],
    reportedMessageIds: data.reports.flatMap((r) => (r.message_id ? [r.message_id] : [])),
    people: data.people.map((p) => climberFrom(p, gyms, data.week, photoLink)),
  };
  return { ...rest, gyms: gyms.gyms }; // last, because reading the rows above adds the gyms they name
}

// ------------------------------------------------------------------ sending changes

type Row = Record<string, unknown>;
/** One write. All of them can be repeated without harm, in case an answer got lost on the way. */
export type CloudOp =
  | { op: 'upsert'; table: string; row: Row; on: string; keep?: true } // keep: leave a row that's already there alone
  | { op: 'update'; table: string; row: Row; match: Row }
  | { op: 'delete'; table: string; match: Row }
  | { op: 'removeFiles'; paths: string[] };

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Rows that are new or changed, and the ids of those that are gone. */
function changes<T>(before: T[], after: T[], idOf: (item: T) => string) {
  const old = new Map(before.map((x) => [idOf(x), x]));
  const now = new Set(after.map(idOf));
  return {
    saved: after.filter((x) => !same(old.get(idOf(x)), x)),
    gone: [...old.keys()].filter((id) => !now.has(id)),
  };
}

const added = (before: string[], after: string[]) => after.filter((id) => !before.includes(id));

/**
 * What to send after something changed. It compares the two states rather than looking at the
 * action, so a new action needs nothing here unless it adds a new kind of data.
 */
export function opsFor(before: AppState, after: AppState, uid: string, filesOf: (state: AppState) => ReadonlySet<string>): CloudOp[] {
  if (before === after) return [];
  const ops: CloudOp[] = [];
  const last: CloudOp[] = []; // after the rest, so nothing points at what they remove

  if (before.profile && after.profile) {
    const row = profileColumns(after.profile, after);
    if (!same(row, profileColumns(before.profile, before))) ops.push({ op: 'update', table: 'profiles', row, match: { id: uid } });
  }

  const climbs = (s: AppState) => [
    ...s.posts.filter((p) => p.authorId === ME).map((p) => postRow(p, uid, s)),
    ...s.trash.map((t) => postRow(t.post, uid, s, t.deletedAt)),
    ...s.drafts.map((d) => draftRow(d, uid, s)),
  ];
  const mine = changes(climbs(before), climbs(after), (c) => c.id);
  ops.push(...mine.saved.map((row): CloudOp => ({ op: 'upsert', table: 'climbs', row, on: 'id' })));
  last.push(...mine.gone.map((id): CloudOp => ({ op: 'delete', table: 'climbs', match: { id } })));

  const logs = (s: AppState) => s.sessions.map((x) => sessionRow(x, uid, s));
  const log = changes(logs(before), logs(after), (s) => s.id);
  ops.push(...log.saved.map((row): CloudOp => ({ op: 'upsert', table: 'sessions', row, on: 'id' })));
  last.push(...log.gone.map((id): CloudOp => ({ op: 'delete', table: 'sessions', match: { id } })));

  const songs = changes(before.savedSongs, after.savedSongs, (s) => s.songId);
  ops.push(...songs.saved.map((s): CloudOp => ({ op: 'upsert', table: 'saved_songs', row: songRow(s, uid), on: 'user_id,song_id' })));
  last.push(...songs.gone.map((song_id): CloudOp => ({ op: 'delete', table: 'saved_songs', match: { user_id: uid, song_id } })));

  // likes, comments and hidden comments, on posts that are there before and after
  const was = new Map(before.posts.map((p) => [p.id, p]));
  for (const post of after.posts) {
    const old = was.get(post.id);
    if (!old || old === post) continue;
    const climb_id = post.id;
    const liked = post.bumps.includes(ME);
    if (liked && !old.bumps.includes(ME)) ops.push({ op: 'upsert', table: 'likes', row: { climb_id, user_id: uid }, on: 'climb_id,user_id', keep: true });
    if (!liked && old.bumps.includes(ME)) last.push({ op: 'delete', table: 'likes', match: { climb_id, user_id: uid } });
    for (const c of post.comments) {
      if (c.authorId !== ME || old.comments.some((x) => x.id === c.id)) continue;
      ops.push({ op: 'upsert', table: 'comments', row: { id: c.id, climb_id, user_id: uid, text: c.text, created_at: iso(c.at) }, on: 'id', keep: true });
    }
    for (const c of old.comments) {
      if (post.comments.some((x) => x.id === c.id)) continue;
      if (c.authorId === ME) last.push({ op: 'delete', table: 'comments', match: { id: c.id } });
      // taking away someone else's comment is how you report it
      else ops.push(report(c.id, { climb_id, comment_id: c.id, reported_user_id: c.authorId }));
    }
  }

  /** The report's id is the reported thing's id mixed with yours, so sending it twice makes one report. */
  function report(thing: string, about: Row): CloudOp {
    return { op: 'upsert', table: 'reports', row: { id: mixIds(thing, uid), reporter_id: uid, ...about }, on: 'id', keep: true };
  }
  for (const id of added(before.reportedPostIds, after.reportedPostIds)) {
    ops.push(report(id, { climb_id: id, reported_user_id: after.posts.find((p) => p.id === id)?.authorId ?? null }));
  }

  for (const id of added(before.reportedMessageIds, after.reportedMessageIds)) {
    ops.push(report(id, { message_id: id, reported_user_id: after.messages.find((m) => m.id === id)?.withId ?? null }));
  }

  const sent = new Set(before.messages.map((m) => m.id));
  for (const m of after.messages) {
    if (m.mine && !sent.has(m.id)) ops.push({ op: 'upsert', table: 'messages', row: messageRow(m, uid), on: 'id', keep: true });
  }
  for (const c of changes(before.chats, after.chats, (x) => x.withId).saved) {
    const row = { user_id: uid, other_id: c.withId, read_at: c.readAt === undefined ? null : iso(c.readAt), cleared_at: c.clearedAt === undefined ? null : iso(c.clearedAt) };
    ops.push({ op: 'upsert', table: 'chat_reads', row, on: 'user_id,other_id' });
  }

  const pair = (table: string, a: string, b: string, from: string[], to: string[]) => {
    ops.push(...added(from, to).map((id): CloudOp => ({ op: 'upsert', table, row: { [a]: uid, [b]: id }, on: `${a},${b}`, keep: true })));
    last.push(...added(to, from).map((id): CloudOp => ({ op: 'delete', table, match: { [a]: uid, [b]: id } })));
  };
  pair('follows', 'follower_id', 'following_id', before.friendIds, after.friendIds);
  pair('chat_accepts', 'user_id', 'other_id', before.acceptedIds, after.acceptedIds);
  pair('blocks', 'blocker_id', 'blocked_id', before.blockedIds, after.blockedIds);

  const isIn = (s: AppState, id: string) => s.groups.some((g) => g.id === id);
  for (const g of after.groups.filter((x) => !isIn(before, x.id))) {
    if (g.mine) {
      const row = { id: g.id, name: g.name, invite_code: g.code, home_gym: gymNameOf(after, g.gymId), is_public: g.isPublic ?? false, created_by: uid };
      ops.push({ op: 'upsert', table: 'groups', row, on: 'id', keep: true });
    }
    for (const user_id of g.mine ? [uid, ...g.memberIds] : [uid]) {
      ops.push({ op: 'upsert', table: 'group_members', row: { group_id: g.id, user_id }, on: 'group_id,user_id', keep: true });
    }
  }
  for (const g of before.groups.filter((x) => !isIn(after, x.id))) {
    last.push(g.mine ? { op: 'delete', table: 'groups', match: { id: g.id } } : { op: 'delete', table: 'group_members', match: { group_id: g.id, user_id: uid } });
  }

  const stillUsed = filesOf(after);
  const paths = [...filesOf(before)].filter((path) => path.startsWith(`${uid}/`) && !stillUsed.has(path));
  if (paths.length > 0) last.push({ op: 'removeFiles', paths });

  return [...ops, ...last];
}

/** Two UUIDs into one, always the same way. */
export function mixIds(a: string, b: string): string {
  const [x, y] = [a, b].map((id) => id.replace(/-/g, ''));
  const hex = Array.from(x, (digit, i) => (parseInt(digit, 16) ^ parseInt(y[i], 16)).toString(16)).join('');
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-');
}

// ------------------------------------------------------------------ bringing over what's on this phone

/** Is there anything of your own in the data kept on this phone? */
export function hasOwnData(local: AppState): boolean {
  return local.sessions.length + local.drafts.length + local.savedSongs.length > 0 || local.posts.some((p) => p.authorId === ME);
}

/**
 * Add your own things from this phone to an account. Posts come in as "Only me", because they were
 * made when nobody else could see them. Sample climbers and what they said stay behind.
 */
export function bringOver(account: AppState, local: AppState, newId: () => string, now: number): AppState {
  const book = gymBook(account.gyms);
  const gym = (id: string) => book.idOf(local.gyms.find((g) => g.id === id)?.name ?? null);
  const posts = local.posts
    .filter((p) => p.authorId === ME)
    .map((p): Post => ({ ...p, id: newId(), gymId: gym(p.gymId), audience: 'me', taggedIds: [], bumps: [], comments: [] }));
  const sessions = local.sessions.map((s): Session => ({ ...s, id: newId(), gymId: gym(s.gymId), endedAt: s.endedAt ?? now }));
  const drafts = local.drafts.map((d): SavedDraft => ({ ...d, id: newId(), gymId: gym(d.gymId), taggedIds: [], audience: 'me' }));
  const songs = local.savedSongs.filter((s) => !account.savedSongs.some((x) => x.songId === s.songId));
  return {
    ...account,
    posts: [...posts, ...account.posts],
    sessions: [...sessions, ...account.sessions].sort((a, b) => b.startedAt - a.startedAt),
    drafts: [...drafts, ...account.drafts],
    savedSongs: [...songs, ...account.savedSongs],
    gyms: book.gyms,
  };
}

/** What stays on the phone after that. */
export function leftBehind(local: AppState): AppState {
  return { ...local, posts: local.posts.filter((p) => p.authorId !== ME), sessions: [], activeSessionId: null, drafts: [], savedSongs: [] };
}
