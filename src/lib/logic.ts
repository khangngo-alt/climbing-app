// Pure app logic: no React, no phone APIs. That makes it easy to test
// (see tests/logic.test.ts). Keep imports here type-only.
import type {
  AppState,
  Attempt,
  Chat,
  Climber,
  Comment,
  Group,
  Gym,
  Message,
  Post,
  Problem,
  Profile,
  SavedDraft,
  Session,
  Song,
  Trim,
  VideoRef,
} from '../types';

export const ME = 'me';
export const MIN_GRADE = -1; // VB
export const MAX_GRADE = 12; // V12 and up
export const GRADES = Array.from({ length: MAX_GRADE - MIN_GRADE + 1 }, (_, i) => MIN_GRADE + i);
export const MIN_CLIP_SEC = 15;
export const MAX_CLIP_SEC = 30;
export const MIN_SONG_SEC = 5;
export const PREVIEW_SEC = 30; // how much of a song Apple lets us play

export const emptyState: AppState = {
  version: 1,
  profile: null,
  sessions: [],
  activeSessionId: null,
  posts: [],
  blockedIds: [],
  reportedPostIds: [],
  friendIds: [],
  groups: [],
  drafts: [],
  savedSongs: [],
  gyms: [],
  trash: [],
  people: [],
  publicGroups: [],
  notInFeed: [],
  messages: [],
  chats: [],
  acceptedIds: [],
  openTo: [],
  reportedMessageIds: [],
  signedOut: false,
};

/** A random UUID, which is what the database uses. Made by hand because crypto.randomUUID is missing on plain http. */
export function makeId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-');
}

export function newAttempt(sent: boolean, video?: VideoRef): Attempt {
  return { id: makeId(), at: Date.now(), sent, video };
}

// ------------------------------------------------------------------ labels

export function gradeLabel(grade: number): string {
  if (grade <= MIN_GRADE) return 'VB';
  return grade >= MAX_GRADE ? `V${MAX_GRADE}+` : `V${grade}`;
}

/** "V5 Green", or just "V5" when no hold color was picked. */
export function climbName(climb: { grade: number; color?: string }): string {
  return climb.color ? `${gradeLabel(climb.grade)} ${climb.color}` : gradeLabel(climb.grade);
}

export function plural(n: number, word: string, many = `${word}s`): string {
  return `${n} ${n === 1 ? word : many}`;
}

export function timeAgo(then: number, now: number): string {
  const minutes = Math.floor((now - then) / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

/** "2h ago" for a week, then the date. */
export function postDate(then: number, now: number): string {
  if (now - then < 7 * 24 * 60 * 60 * 1000) return timeAgo(then, now);
  return new Date(then).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

/** 75 -> "1:15", 3725 -> "1:02:05" */
export function clock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

// ------------------------------------------------------------------ climbing

export function isSent(problem: Problem): boolean {
  return problem.attempts.some((a) => a.sent);
}

/** Which try got the send (1 = flash), or null if not sent yet. */
export function triesToSend(problem: Problem): number | null {
  const index = problem.attempts.findIndex((a) => a.sent);
  return index === -1 ? null : index + 1;
}

/** The clip worth sharing: the send if it was filmed, otherwise the latest filmed try. */
export function bestClip(problem: Problem): VideoRef | undefined {
  const filmed = problem.attempts.filter((a) => a.video);
  return (filmed.find((a) => a.sent) ?? filmed[filmed.length - 1])?.video;
}

export type Stats = {
  sessions: number;
  attempts: number;
  problems: number;
  sends: number;
  flashes: number;
  sendRate: number; // 0..100, problems sent out of problems tried
  hardest: number | null;
};

export function computeStats(sessions: Session[]): Stats {
  let attempts = 0;
  let problems = 0;
  let sends = 0;
  let flashes = 0;
  let hardest: number | null = null;
  let counted = 0;

  for (const session of sessions) {
    let sessionHasTries = false;
    for (const problem of session.problems) {
      if (problem.attempts.length === 0) continue;
      sessionHasTries = true;
      problems += 1;
      attempts += problem.attempts.length;
      const tries = triesToSend(problem);
      if (tries !== null) {
        sends += 1;
        if (tries === 1) flashes += 1;
        hardest = hardest === null ? problem.grade : Math.max(hardest, problem.grade);
      }
    }
    if (sessionHasTries) counted += 1;
  }

  return {
    sessions: counted,
    attempts,
    problems,
    sends,
    flashes,
    sendRate: problems === 0 ? 0 : Math.round((sends / problems) * 100),
    hardest,
  };
}

/** Monday 00:00 (phone's local time) of the week containing `ts`. */
export function weekStart(ts: number): number {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d.getTime();
}

/**
 * Consecutive weeks with at least one session. Weekly on purpose: a daily streak
 * would reward climbing without rest days. This week doesn't break the streak
 * until it's over.
 */
export function weekStreak(sessions: Session[], now: number): number {
  const weeks = new Set(
    sessions.filter((s) => s.problems.some((p) => p.attempts.length > 0)).map((s) => weekStart(s.startedAt)),
  );
  const previousWeek = (week: number) => weekStart(week - 1);
  let cursor = weekStart(now);
  if (!weeks.has(cursor)) cursor = previousWeek(cursor);
  let streak = 0;
  while (weeks.has(cursor)) {
    streak += 1;
    cursor = previousWeek(cursor);
  }
  return streak;
}

// ------------------------------------------------------------------ friends and groups

/** Who to name under a post, and how many more liked it. A friend first, then you, then anyone. */
export function likedBy(
  post: Pick<Post, 'bumps'>,
  { friendIds, blockedIds }: Pick<AppState, 'friendIds' | 'blockedIds'>,
): { id: string; others: number } | null {
  const ids = [...new Set(post.bumps)].filter((id) => !blockedIds.includes(id));
  const id = ids.find((i) => friendIds.includes(i)) ?? ids.find((i) => i === ME) ?? ids[0];
  return id === undefined ? null : { id, others: ids.length - 1 };
}

/** Climbs you've logged since Monday. */
export function weeklyClimbs(sessions: Session[], now: number): number {
  const monday = weekStart(now);
  return sessions
    .filter((s) => s.startedAt >= monday)
    .reduce((sum, s) => sum + s.problems.filter((p) => p.attempts.length > 0).length, 0);
}

export type Standing = { id: string; climbs: number; rank: number };

/** Climbs you've shared since Monday: all that's known about other people, whose logs are private. */
export function weeklyShared(posts: Post[], now: number): number {
  const monday = weekStart(now);
  return posts.filter((p) => p.authorId === ME && p.audience !== 'me' && p.createdAt >= monday).length;
}

/** "3 climbs shared this week", for people whose logs you can't see. */
export function weekShared({ weekClimbs }: Pick<Climber, 'weekClimbs'>): string {
  return weekClimbs === 0 ? 'Nothing shared this week' : `${plural(weekClimbs, 'climb')} shared this week`;
}

/** You, your friends and your groups, most climbs this week first. The top few, and always you. */
export function leaderboard(state: AppState, climbers: Climber[], now: number, top = 5, mine = weeklyClimbs(state.sessions, now)): Standing[] {
  const ids = new Set([...state.friendIds, ...state.groups.flatMap((g) => g.memberIds)]);
  const others = climbers
    .filter((c) => ids.has(c.id) && !state.blockedIds.includes(c.id))
    .map((c) => ({ id: c.id, climbs: c.weekClimbs }));
  return [{ id: ME, climbs: mine }, ...others]
    .sort((a, b) => b.climbs - a.climbs)
    .map((row, i) => ({ ...row, rank: i + 1 }))
    .filter((row) => row.rank <= top || row.id === ME);
}

/** What's wrong with a username, or null if it's fine. */
export function usernameProblem(username: string, taken: string[]): string | null {
  if (username.length < 3) return 'Use at least 3 characters.';
  if (username.length > 20) return 'Use 20 characters or fewer.';
  if (!/^[a-z0-9_.]+$/.test(username)) return 'Use only lowercase letters, numbers, _ and .';
  if (isObjectionable(username)) return 'Pick a different username.';
  if (taken.some((t) => t.toLowerCase() === username)) return 'That username is taken.';
  return null;
}

/** What's wrong with an email address, or null if it's fine or empty. */
export function emailProblem(email: string): string | null {
  return email === '' || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? null : 'That doesn’t look like an email address.';
}

/** What's wrong with a phone number, or null if it's fine or empty. */
export function phoneProblem(phone: string): string | null {
  if (phone === '') return null;
  const digits = phone.replace(/\D/g, '').length;
  return /^\+?[\d\s().-]+$/.test(phone) && digits >= 7 && digits <= 15 ? null : 'That doesn’t look like a phone number.';
}

/** A free username based on someone's name. */
export function suggestUsername(name: string, taken: string[]): string {
  const letters = name
    .normalize('NFD') // splits accents off, so "José" keeps its e
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .slice(0, 16);
  const base = usernameProblem(letters, []) === null ? letters : 'climber';
  let username = base;
  for (let n = 2; usernameProblem(username, taken) !== null; n++) username = `${base}${n}`;
  return username;
}

export const CODE_LENGTH = 6;
const CODE_LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no 0/O or 1/I/L, which look alike

export function makeCode(): string {
  return Array.from({ length: CODE_LENGTH }, () => CODE_LETTERS[Math.floor(Math.random() * CODE_LETTERS.length)]).join('');
}

/** Tidy up a typed or pasted invite code. */
export function cleanCode(text: string): string {
  return text.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, CODE_LENGTH);
}

// ------------------------------------------------------------------ posting a climb

export type Outcome = 'Flash' | 'Send' | 'Attempt';
type Result = { sent: boolean; attempts: number };

export function outcomeOf({ sent, attempts }: Result): Outcome {
  return !sent ? 'Attempt' : attempts === 1 ? 'Flash' : 'Send';
}

/** Flash means first try; a send that isn't a flash took at least two. */
export function setOutcome(outcome: Outcome, attempts: number): Result {
  if (outcome === 'Flash') return { sent: true, attempts: 1 };
  if (outcome === 'Send') return { sent: true, attempts: Math.max(2, attempts) };
  return { sent: false, attempts: Math.max(1, attempts) };
}

const clamp = (n: number, low: number, high: number) => Math.min(Math.max(n, low), Math.max(low, high));

/**
 * Keep a trim inside the clip and 15 to 30 seconds long. The end being dragged wins
 * and pushes the other one. Clips under 15 seconds are kept whole.
 */
export function clampTrim(trim: Trim, clipSec: number, moving: 'start' | 'end' = 'start'): Trim {
  if (clipSec <= MIN_CLIP_SEC) return { startSec: 0, endSec: clipSec };
  if (moving === 'start') {
    const startSec = clamp(trim.startSec, 0, clipSec - MIN_CLIP_SEC);
    return { startSec, endSec: clamp(trim.endSec, startSec + MIN_CLIP_SEC, Math.min(startSec + MAX_CLIP_SEC, clipSec)) };
  }
  const endSec = clamp(trim.endSec, MIN_CLIP_SEC, clipSec);
  return { startSec: clamp(trim.startSec, Math.max(0, endSec - MAX_CLIP_SEC), endSec - MIN_CLIP_SEC), endSec };
}

type Segment = { startTimeSec: number; durationSec: number };

/** Keep a song segment inside the song (or its preview) and 5 to 30 seconds long. */
export function clampSegment(segment: Segment, songSec: number): Segment {
  const durationSec = Math.min(clamp(Math.round(segment.durationSec), MIN_SONG_SEC, MAX_CLIP_SEC), songSec);
  // to a tenth, so that dragging looks smooth
  return { durationSec, startTimeSec: clamp(Math.round(segment.startTimeSec * 10) / 10, 0, Math.floor(songSec - durationSec)) };
}

/** Drag one edge of a segment while the other stays put. */
export function moveEdge({ startTimeSec, durationSec }: Segment, edge: 'start' | 'end', toSec: number, songSec: number): Segment {
  const endSec = startTimeSec + durationSec;
  const room = Math.min(MAX_CLIP_SEC, Math.floor(edge === 'start' ? endSec : songSec - startTimeSec));
  const next = clamp(Math.round(edge === 'start' ? endSec - toSec : toSec - startTimeSec), MIN_SONG_SEC, room);
  return clampSegment({ durationSec: next, startTimeSec: edge === 'start' ? endSec - next : startTimeSec }, songSec);
}

/** The next length when tapping through the usual ones. */
export function nextLength(durationSec: number, songSec: number): number {
  const lengths = [10, 15, 30].filter((n) => n <= songSec);
  return lengths.find((n) => n > durationSec) ?? lengths[0] ?? durationSec;
}

/** Sound as a row of bars: how loud each stretch is, 0 to 1, against the loudest one. */
export function soundBars(samples: ArrayLike<number>, count: number): number[] {
  const loudness = Array.from({ length: count }, (_, i) => {
    const from = Math.floor((i * samples.length) / count);
    const to = Math.floor(((i + 1) * samples.length) / count);
    let sum = 0;
    for (let n = from; n < to; n++) sum += samples[n] ** 2;
    return to > from ? Math.sqrt(sum / (to - from)) : 0;
  });
  const loudest = Math.max(...loudness);
  return loudness.map((n) => (loudest > 0 ? n / loudest : 0));
}

/** Turn Apple's search response into songs, skipping anything we couldn't play. */
export function parseSongs(data: unknown): Song[] {
  const results = (data as { results?: unknown } | null)?.results;
  if (!Array.isArray(results)) return [];
  const songs = new Map<string, Song>();
  for (const r of results as Record<string, unknown>[]) {
    const { trackId, trackName, artistName, previewUrl, artworkUrl100, trackViewUrl, trackTimeMillis } = r ?? {};
    if (typeof trackId !== 'number' || typeof trackName !== 'string' || typeof trackTimeMillis !== 'number') continue;
    if (typeof previewUrl !== 'string' || !previewUrl.startsWith('https://')) continue;
    const songId = String(trackId);
    songs.set(songId, {
      songId,
      title: trackName,
      artist: typeof artistName === 'string' ? artistName : '',
      artworkUrl: typeof artworkUrl100 === 'string' ? artworkUrl100.replace('100x100', '200x200') : '',
      previewUrl,
      storeUrl: typeof trackViewUrl === 'string' && trackViewUrl.startsWith('https://') ? trackViewUrl : undefined,
      lengthSec: Math.floor(trackTimeMillis / 1000),
    });
  }
  return [...songs.values()];
}

/** Apple's answer for several artists at once, as one mixed list: everyone's top song, then everyone's second... */
export function mixArtists(data: unknown, each = 4): Song[] {
  const results = (data as { results?: unknown } | null)?.results;
  if (!Array.isArray(results)) return [];
  // each artist's own entry comes first, followed by their songs
  const artists: { name: string; rows: unknown[] }[] = [];
  for (const r of results as Record<string, unknown>[]) {
    if (r?.wrapperType === 'artist') artists.push({ name: String(r.artistName).toLowerCase(), rows: [] });
    else artists.at(-1)?.rows.push(r);
  }
  const plain = (title: string) => title.toLowerCase().split(/ [([-]/)[0];
  const seen = new Set<string>();
  const lists = artists.map(({ name, rows }) =>
    parseSongs({ results: rows })
      // skip guest spots on other people's songs, and remixes of one already listed
      .filter((s) => s.artist.toLowerCase().includes(name) && !seen.has(plain(s.title)) && seen.add(plain(s.title)))
      .slice(0, each),
  );
  return Array.from({ length: each }, (_, i) => lists.flatMap((list) => list[i] ?? [])).flat();
}

/** Song ids from Apple's top-songs chart, best first, without holiday music (it fills the chart every December). */
export function parseChart(data: unknown): string[] {
  const entries = (data as { feed?: { entry?: unknown } } | null)?.feed?.entry;
  if (!Array.isArray(entries)) return [];
  type Entry = {
    id?: { attributes?: Record<string, string> };
    category?: { attributes?: { term?: string } };
    'im:name'?: { label?: string };
  };
  return (entries as Entry[]).flatMap((e) => {
    const id = e?.id?.attributes?.['im:id'];
    const about = `${e?.category?.attributes?.term} ${e?.['im:name']?.label}`;
    return id && !/holiday|christmas|xmas|santa/i.test(about) ? [id] : [];
  });
}

/** Loudness of the lows through to the highs, each 0 to 1, from an analyser's byte frequency data. */
export function bandLevels(bins: ArrayLike<number>): number[] {
  const edges = [0, 0.02, 0.06, 0.17, 0.5].map((part) => Math.round(part * bins.length));
  return edges.slice(1).map((end, i) => {
    const start = Math.min(edges[i], bins.length - 1);
    const stop = Math.max(end, start + 1);
    let sum = 0;
    for (let bin = start; bin < stop; bin++) sum += bins[bin] ?? 0;
    return (sum / (stop - start) / 255) ** 2; // squared, so beats stand out from the rest
  });
}

export type BeatBar = { height: number; peak: number; low: number };

const QUIETEST_PEAK = 0.03; // so near-silence isn't blown up into movement

/**
 * One frame of the beat icon. Each bar is measured against its own recent high and low, because
 * treble is always far quieter than bass, and bass rarely drops to nothing. Bars jump up with a beat and ease back down.
 */
export function moveBars(bars: BeatBar[], levels: number[]): BeatBar[] {
  return levels.map((level, i) => {
    const { height, peak, low } = bars[i] ?? { height: 0, peak: 0, low: level };
    const newPeak = Math.max(level, peak * 0.995, QUIETEST_PEAK);
    const newLow = Math.min(level, low + (newPeak - low) * 0.005);
    const floor = newLow * 0.7; // not all the way, so a steady note still shows
    const target = (level - floor) / (newPeak - floor);
    return { height: height + (target - height) * (target > height ? 0.5 : 0.15), peak: newPeak, low: newLow };
  });
}

// ------------------------------------------------------------------ gyms

export type Place = { lat: number; lon: number };
export type NearbyGym = Gym & { km: number };

/** Straight-line distance over the ground. */
export function distanceKm(a: Place, b: Place): number {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lon - a.lon) * rad) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function distanceLabel(km: number, miles: boolean): string {
  const n = miles ? km / 1.609344 : km;
  return `${n < 10 ? Math.max(0.1, n).toFixed(1) : Math.round(n)} ${miles ? 'mi' : 'km'}`;
}

/** Turn an OpenStreetMap answer into gyms, nearest first. */
export function parseGyms(data: unknown, here: Place): NearbyGym[] {
  const elements = (data as { elements?: unknown } | null)?.elements;
  if (!Array.isArray(elements)) return [];
  type Element = Partial<Place> & { type?: string; id?: number; center?: Place; tags?: { name?: string } };
  const found: (NearbyGym & Place)[] = [];
  for (const e of elements as Element[]) {
    const { lat, lon } = e?.center ?? e ?? {};
    const name = e?.tags?.name?.trim();
    if (!name || typeof lat !== 'number' || typeof lon !== 'number') continue;
    // the map often has both the building and a pin inside it
    if (found.some((g) => g.name === name && distanceKm(g, { lat, lon }) < 0.3)) continue;
    found.push({ id: `osm-${e.type}-${e.id}`, name, lat, lon, km: distanceKm(here, { lat, lon }) });
  }
  return found.sort((a, b) => a.km - b.km).map(({ id, name, km }) => ({ id, name, km }));
}

/** A gym typed by hand. The same name always gives the same gym. */
export function typedGym(text: string): Gym {
  const name = text.trim().replace(/\s+/g, ' ');
  return { id: `typed-${name.toLowerCase()}`, name };
}

/** Which clip should play: the one most on screen, if enough of it shows. First one wins a tie. */
export function mostVisible(ratios: Iterable<[id: string, ratio: number]>, enough = 0.6): string | null {
  let best: string | null = null;
  let bestRatio = 0;
  for (const [id, ratio] of ratios) {
    if (ratio >= enough && ratio > bestRatio) {
      best = id;
      bestRatio = ratio;
    }
  }
  return best;
}

// ------------------------------------------------------------------ safety

// A first line of defense only. Real moderation has to run on a server.
const BLOCKED_WORDS = ['fuck', 'shit', 'bitch', 'asshole', 'cunt', 'kys', 'kill yourself'];

export function isObjectionable(text: string): boolean {
  const normalized = ` ${text.toLowerCase().replace(/[^a-z0-9]+/g, ' ')} `;
  return BLOCKED_WORDS.some((w) => normalized.includes(` ${w} `) || normalized.includes(` ${w}ing `));
}

export function visiblePosts(state: AppState, gymId: string | null): Post[] {
  return state.posts
    .filter((p) => !state.blockedIds.includes(p.authorId))
    .filter((p) => !state.reportedPostIds.includes(p.id))
    .filter((p) => gymId === null || p.gymId === gymId)
    .sort((a, b) => b.createdAt - a.createdAt);
}

/** Shared climbs from your home gym: filmed there, or by people who climb there. */
export function gymPosts(state: AppState, climbers: Climber[]): Post[] {
  const home = state.profile?.gymId;
  if (!home) return [];
  const locals = new Set([ME, ...climbers.filter((c) => c.gymId === home).map((c) => c.id)]);
  return visiblePosts(state, null).filter((p) => p.audience !== 'me' && (p.gymId === home || locals.has(p.authorId)));
}

// ------------------------------------------------------------------ messages

export const MAX_MESSAGE = 1000;

/** What you see of a conversation, oldest first. */
export function messagesWith(state: AppState, withId: string): Message[] {
  const cleared = state.chats.find((c) => c.withId === withId)?.clearedAt ?? 0;
  return state.messages.filter((m) => m.withId === withId && m.at > cleared).sort((a, b) => a.at - b.at);
}

/** Someone you haven't added, accepted or written to. */
export function isRequest(state: AppState, withId: string): boolean {
  const known = state.friendIds.includes(withId) || state.acceptedIds.includes(withId);
  return !known && state.messages.some((m) => m.withId === withId) && !state.messages.some((m) => m.withId === withId && m.mine);
}

export type ChatSummary = { withId: string; last: Message; unread: number; request: boolean };

/** Your conversations, latest first. */
export function chatList(state: AppState): ChatSummary[] {
  return [...new Set(state.messages.map((m) => m.withId))]
    .filter((id) => !state.blockedIds.includes(id))
    .flatMap((withId) => {
      const messages = messagesWith(state, withId);
      const last = messages.at(-1);
      if (!last) return [];
      const read = state.chats.find((c) => c.withId === withId)?.readAt ?? 0;
      return [{ withId, last, unread: messages.filter((m) => !m.mine && m.at > read).length, request: isRequest(state, withId) }];
    })
    .sort((a, b) => b.last.at - a.last.at);
}

/** Will more than one message get through? The database decides the same way: see can_message() in schema.sql. */
export function isOpenTo(state: AppState, withId: string): boolean {
  return state.openTo.includes(withId) || state.messages.some((m) => m.withId === withId && !m.mine);
}

export function mayWrite(state: AppState, withId: string): boolean {
  return isOpenTo(state, withId) || !state.messages.some((m) => m.withId === withId);
}

function updateChat(state: AppState, withId: string, changes: Partial<Chat>): AppState {
  const old = state.chats.find((c) => c.withId === withId) ?? { withId };
  return { ...state, chats: [...state.chats.filter((c) => c !== old), { ...old, ...changes }] };
}

const latestAt = (messages: Message[]) => messages.reduce((top, m) => Math.max(top, m.at), 0);

export const TRASH_DAYS = 30;
const DAY = 24 * 60 * 60 * 1000;

/** How long a deleted post has left, rounded up. 0 = time to go. */
export function trashDaysLeft(deletedAt: number, now: number): number {
  return Math.max(0, Math.ceil(TRASH_DAYS - (now - deletedAt) / DAY));
}

/** Every place a clip can be used. New places in AppState go here, or their clips get deleted while in use. */
function allVideos(state: AppState): VideoRef[] {
  return [
    ...state.sessions.flatMap((s) => s.problems.flatMap((p) => p.attempts.map((a) => a.video))),
    ...state.posts.map((p) => p.video),
    ...state.drafts.map((d) => d.video),
    ...state.trash.map((t) => t.post.video),
  ].filter((v) => v !== undefined);
}

/** Names of saved video files that something still points at. */
export function referencedVideos(state: AppState): Set<string> {
  return new Set(allVideos(state).flatMap((v) => (v.kind === 'saved' ? [v.name] : [])));
}

/** Paths of uploaded files, clips and their pictures, that something still points at. */
export function referencedFiles(state: AppState): Set<string> {
  return new Set(allVideos(state).flatMap((v) => (v.kind === 'cloud' ? [v.path, ...(v.poster ? [v.poster] : [])] : [])));
}

/** Clips of yours that belong in the cloud but are only on this phone so far. Ones that are just in the log stay here. */
export function clipsToUpload(state: AppState): VideoRef[] {
  const found = new Map<string, VideoRef>();
  const mine = state.posts.filter((p) => p.authorId === ME);
  for (const { video } of [...mine, ...state.drafts, ...state.trash.map((t) => t.post)]) {
    if (video?.kind === 'saved' && !found.has(video.name)) found.set(video.name, video);
  }
  return [...found.values()];
}

/** Swap a clip on this phone for its uploaded copy, keeping its trim and cover. */
function uploaded(video: VideoRef | undefined, name: string, path: string, poster?: string): VideoRef | undefined {
  if (video?.kind !== 'saved' || video.name !== name) return video;
  const { kind: _, name: __, ...cut } = video;
  return { ...cut, kind: 'cloud', path, ...(poster && { poster }) };
}

// ------------------------------------------------------------------ state changes

/** Correct which gym a logged climb was at. The other climbs of its session stay where they were. */
function moveClimb(sessions: Session[], activeId: string | null, problemId: string, gymId: string, newId: string): Session[] {
  const from = sessions.find((s) => s.problems.some((p) => p.id === problemId));
  // a session that's still running is at one gym, whatever its posts say
  if (!from || from.gymId === gymId || from.id === activeId) return sessions;
  if (from.problems.length === 1) return sessions.map((s) => (s === from ? { ...s, gymId } : s));
  const climb = from.problems.filter((p) => p.id === problemId);
  const rest = { ...from, problems: from.problems.filter((p) => p.id !== problemId) };
  const sameDay = (s: Session) => new Date(s.startedAt).toDateString() === new Date(from.startedAt).toDateString();
  const to = sessions.find((s) => s.gymId === gymId && s.id !== activeId && sameDay(s));
  if (to) return sessions.map((s) => (s === from ? rest : s === to ? { ...s, problems: [...s.problems, ...climb] } : s));
  // no length of its own, like a climb posted without running a session
  const moved: Session = { id: newId, gymId, startedAt: from.startedAt, endedAt: from.startedAt, problems: climb };
  return sessions.flatMap((s) => (s === from ? [moved, rest] : [s]));
}

export type PostChanges = Pick<
  Post,
  'grade' | 'color' | 'sent' | 'attempts' | 'styles' | 'video' | 'caption' | 'music' | 'taggedIds' | 'audience'
> & { gymId?: string }; // left out: stays where it was

/** What the server knows about you, in the app's own shape. */
export type CloudData = Omit<AppState, 'version' | 'signedOut'>;

export type Action =
  | { type: 'load'; state: AppState }
  /** the server's version of everything; only sent when nothing of ours is still on its way there */
  | { type: 'sync'; data: CloudData }
  /** people found by searching, so their names are known */
  | { type: 'meet'; people: Climber[]; gyms: Gym[] }
  | { type: 'clipUploaded'; name: string; path: string; poster?: string }
  | { type: 'onboard'; profile: Profile; seedPosts: Post[]; friendIds: string[] }
  | { type: 'setProfile'; profile: Profile }
  | { type: 'startSession'; id: string; gymId: string; at: number }
  | { type: 'endSession'; at: number }
  | { type: 'deleteSession'; sessionId: string }
  | { type: 'addProblem'; id: string; grade: number; color?: string }
  | { type: 'deleteProblem'; problemId: string }
  | { type: 'addAttempt'; problemId: string; attempt: Attempt }
  | { type: 'undoAttempt'; problemId: string }
  /** draftId: the draft this came from. It goes in the same step, so its clip is never left unreferenced. */
  | { type: 'addPost'; post: Post; draftId?: string }
  /** post a climb and log it; sessionId is only used if a new session is needed */
  | { type: 'postClimb'; post: Post; problemId: string; sessionId: string; draftId?: string }
  // sessionId: for the new session, if changing the gym needs one
  | { type: 'editPost'; postId: string; changes: PostChanges; sessionId: string }
  | { type: 'saveDraft'; draft: SavedDraft }
  | { type: 'deleteDraft'; draftId: string }
  | { type: 'toggleSavedSong'; song: Song }
  | { type: 'addGym'; gym: Gym }
  | { type: 'addFriend'; climberId: string }
  | { type: 'removeFriend'; climberId: string }
  | { type: 'joinGroup'; group: Group }
  | { type: 'leaveGroup'; groupId: string }
  /** moves your post to the trash; its clip stays until it leaves there */
  | { type: 'deletePost'; postId: string; at: number }
  | { type: 'restorePost'; postId: string }
  | { type: 'deleteForever'; postId: string }
  | { type: 'emptyOldTrash'; now: number }
  | { type: 'pinPost'; postId: string; at: number | null } // null: unpin
  | { type: 'toggleBump'; postId: string }
  | { type: 'addComment'; postId: string; comment: Comment }
  | { type: 'deleteComment'; postId: string; commentId: string }
  | { type: 'toggleCommentLike'; postId: string; commentId: string }
  | { type: 'report'; postId: string }
  | { type: 'block'; climberId: string }
  | { type: 'unblock'; climberId: string }
  | { type: 'sendMessage'; message: Message }
  /** one that arrived just now, or the server's copy of your own */
  | { type: 'receiveMessage'; message: Message }
  | { type: 'acceptChat'; withId: string }
  | { type: 'readChat'; withId: string }
  /** for you only */
  | { type: 'deleteChat'; withId: string }
  | { type: 'reportMessage'; messageId: string }
  | { type: 'signOut' }
  | { type: 'signIn' }
  | { type: 'reset' };

function updateActive(state: AppState, change: (s: Session) => Session): AppState {
  return {
    ...state,
    sessions: state.sessions.map((s) => (s.id === state.activeSessionId ? change(s) : s)),
  };
}

function updateProblem(state: AppState, problemId: string, change: (p: Problem) => Problem): AppState {
  return updateActive(state, (s) => ({
    ...s,
    problems: s.problems.map((p) => (p.id === problemId ? change(p) : p)),
  }));
}

function updatePost(state: AppState, postId: string, change: (p: Post) => Post): AppState {
  return { ...state, posts: state.posts.map((p) => (p.id === postId ? change(p) : p)) };
}

/** The log entry for a posted climb: that many attempts, with the clip on the last one. */
function problemFrom(post: Post, id: string): Problem {
  return {
    id,
    grade: post.grade,
    color: post.color,
    attempts: Array.from({ length: post.attempts }, (_, i) => {
      const last = i === post.attempts - 1;
      return { id: `${id}-${i}`, at: post.createdAt, sent: last && post.sent, video: last ? post.video : undefined };
    }),
  };
}

/** Add a posted climb to the running session, else today's latest at that gym, else a new one. */
function logPost(sessions: Session[], activeId: string | null, post: Post, problemId: string, sessionId: string): Session[] {
  const problem = problemFrom(post, problemId);
  const day = (ts: number) => new Date(ts).toDateString();
  const target =
    sessions.find((s) => s.id === activeId) ??
    sessions
      .filter((s) => s.gymId === post.gymId && day(s.startedAt) === day(post.createdAt))
      .sort((a, b) => b.startedAt - a.startedAt)[0];
  if (target) return sessions.map((s) => (s === target ? { ...s, problems: [problem, ...s.problems] } : s));
  return [
    { id: sessionId, gymId: post.gymId, startedAt: post.createdAt, endedAt: post.createdAt, problems: [problem] },
    ...sessions,
  ];
}

const toggleMe = (ids: string[]) => (ids.includes(ME) ? ids.filter((id) => id !== ME) : [...ids, ME]);

const withoutDraft = (state: AppState, draftId?: string) => state.drafts.filter((d) => d.id !== draftId);

export function reducer(state: AppState, action: Action): AppState {
  switch (action.type) {
    case 'load':
      return action.state;
    case 'sync': {
      // the server doesn't know about clips still waiting to upload, so carry those over
      const waiting = new Map(
        [...state.posts, ...state.drafts, ...state.trash.map((t) => t.post)].map((x) => [x.id, x.video] as const),
      );
      const keepClip = <T extends { id: string; video?: VideoRef }>(item: T): T => {
        const video = waiting.get(item.id);
        return !item.video && video?.kind === 'saved' ? { ...item, video } : item;
      };
      const { data } = action;
      return {
        ...state,
        ...data,
        posts: data.posts.map(keepClip),
        drafts: data.drafts.map(keepClip),
        trash: data.trash.map((t) => ({ ...t, post: keepClip(t.post) })),
      };
    }
    case 'meet': {
      const known = new Set(state.people.map((c) => c.id));
      const fresh = action.people.filter((c) => !known.has(c.id));
      if (fresh.length === 0) return state;
      const gyms = action.gyms.filter((g) => !state.gyms.some((x) => x.id === g.id));
      return { ...state, people: [...state.people, ...fresh], gyms: [...state.gyms, ...gyms] };
    }
    case 'clipUploaded': {
      const swap = <T extends { video?: VideoRef }>(item: T): T => {
        const video = uploaded(item.video, action.name, action.path, action.poster);
        return video === item.video ? item : { ...item, video };
      };
      return {
        ...state,
        posts: state.posts.map(swap),
        drafts: state.drafts.map(swap),
        trash: state.trash.map((t) => ({ ...t, post: swap(t.post) })),
        sessions: state.sessions.map((s) => ({ ...s, problems: s.problems.map((p) => ({ ...p, attempts: p.attempts.map(swap) })) })),
      };
    }
    case 'onboard':
      return {
        ...state,
        profile: action.profile,
        posts: [...state.posts, ...action.seedPosts],
        friendIds: action.friendIds,
      };
    case 'setProfile':
      return { ...state, profile: action.profile };
    case 'startSession':
      if (state.activeSessionId) return state; // only one at a time
      return {
        ...state,
        activeSessionId: action.id,
        sessions: [{ id: action.id, gymId: action.gymId, startedAt: action.at, problems: [] }, ...state.sessions],
      };
    case 'endSession': {
      const sessions = state.sessions
        .map((s) =>
          s.id === state.activeSessionId
            ? { ...s, endedAt: action.at, problems: s.problems.filter((p) => p.attempts.length > 0) }
            : s,
        )
        // a session with nothing in it isn't worth keeping
        .filter((s) => !(s.id === state.activeSessionId && s.problems.length === 0));
      return { ...state, sessions, activeSessionId: null };
    }
    case 'deleteSession':
      return {
        ...state,
        sessions: state.sessions.filter((s) => s.id !== action.sessionId),
        activeSessionId: state.activeSessionId === action.sessionId ? null : state.activeSessionId,
      };
    case 'addProblem':
      return updateActive(state, (s) => ({
        ...s,
        problems: [{ id: action.id, grade: action.grade, color: action.color, attempts: [] }, ...s.problems],
      }));
    case 'deleteProblem':
      return updateActive(state, (s) => ({ ...s, problems: s.problems.filter((p) => p.id !== action.problemId) }));
    case 'addAttempt':
      return updateProblem(state, action.problemId, (p) => ({ ...p, attempts: [...p.attempts, action.attempt] }));
    case 'undoAttempt':
      return updateProblem(state, action.problemId, (p) => ({ ...p, attempts: p.attempts.slice(0, -1) }));
    case 'addPost':
      return { ...state, posts: [action.post, ...state.posts], drafts: withoutDraft(state, action.draftId) };
    case 'postClimb':
      return {
        ...state,
        posts: [{ ...action.post, problemId: action.problemId }, ...state.posts],
        sessions: logPost(state.sessions, state.activeSessionId, action.post, action.problemId, action.sessionId),
        drafts: withoutDraft(state, action.draftId),
      };
    case 'editPost': {
      const before = state.posts.find((p) => p.id === action.postId);
      if (!before) return state;
      const after = { ...before, ...action.changes };
      // keep the log entry in step, but never drop attempts added to it since
      const relog = (p: Problem): Problem =>
        p.id !== before.problemId
          ? p
          : p.attempts.length === before.attempts
            ? problemFrom(after, p.id)
            : { ...p, grade: after.grade, color: after.color };
      return {
        ...updatePost(state, action.postId, () => after),
        sessions: before.problemId
          ? moveClimb(
              state.sessions.map((s) => ({ ...s, problems: s.problems.map(relog) })),
              state.activeSessionId,
              before.problemId,
              after.gymId,
              action.sessionId,
            )
          : state.sessions,
      };
    }
    case 'saveDraft':
      return { ...state, drafts: [action.draft, ...withoutDraft(state, action.draft.id)] };
    case 'deleteDraft':
      return { ...state, drafts: withoutDraft(state, action.draftId) };
    case 'toggleSavedSong': {
      const others = state.savedSongs.filter((s) => s.songId !== action.song.songId);
      return { ...state, savedSongs: others.length < state.savedSongs.length ? others : [action.song, ...others] };
    }
    case 'addGym':
      return state.gyms.some((g) => g.id === action.gym.id) ? state : { ...state, gyms: [action.gym, ...state.gyms] };
    case 'addFriend':
      return action.climberId === ME || state.friendIds.includes(action.climberId)
        ? state
        : { ...state, friendIds: [...state.friendIds, action.climberId] };
    case 'removeFriend':
      return { ...state, friendIds: state.friendIds.filter((id) => id !== action.climberId) };
    case 'joinGroup':
      return state.groups.some((g) => g.id === action.group.id) ? state : { ...state, groups: [action.group, ...state.groups] };
    case 'leaveGroup':
      return { ...state, groups: state.groups.filter((g) => g.id !== action.groupId) };
    case 'deletePost': {
      const post = state.posts.find((p) => p.id === action.postId);
      if (!post) return state;
      return {
        ...state,
        posts: state.posts.filter((p) => p !== post),
        trash: [{ post, deletedAt: action.at }, ...state.trash],
      };
    }
    case 'restorePost': {
      const found = state.trash.find((t) => t.post.id === action.postId);
      if (!found) return state;
      return { ...state, posts: [found.post, ...state.posts], trash: state.trash.filter((t) => t !== found) };
    }
    case 'deleteForever':
      return { ...state, trash: state.trash.filter((t) => t.post.id !== action.postId) };
    case 'emptyOldTrash': {
      const trash = state.trash.filter((t) => trashDaysLeft(t.deletedAt, action.now) > 0);
      return trash.length === state.trash.length ? state : { ...state, trash };
    }
    case 'pinPost':
      return updatePost(state, action.postId, ({ pinnedAt: _, ...p }) => (action.at === null ? p : { ...p, pinnedAt: action.at }));
    case 'toggleBump':
      return updatePost(state, action.postId, (p) => ({ ...p, bumps: toggleMe(p.bumps) }));
    case 'toggleCommentLike':
      return updatePost(state, action.postId, (p) => ({
        ...p,
        comments: p.comments.map((c) => (c.id === action.commentId ? { ...c, likes: toggleMe(c.likes ?? []) } : c)),
      }));
    case 'addComment':
      return updatePost(state, action.postId, (p) => ({ ...p, comments: [...p.comments, action.comment] }));
    case 'deleteComment':
      return updatePost(state, action.postId, (p) => ({
        ...p,
        comments: p.comments.filter((c) => c.id !== action.commentId),
      }));
    case 'report':
      return state.reportedPostIds.includes(action.postId)
        ? state
        : { ...state, reportedPostIds: [...state.reportedPostIds, action.postId] };
    case 'block':
      return action.climberId === ME || state.blockedIds.includes(action.climberId)
        ? state
        : {
            ...state,
            blockedIds: [...state.blockedIds, action.climberId],
            friendIds: state.friendIds.filter((id) => id !== action.climberId),
          };
    case 'unblock':
      return { ...state, blockedIds: state.blockedIds.filter((id) => id !== action.climberId) };
    case 'sendMessage': {
      // after everything before it, even if this device's clock is behind
      const at = Math.max(action.message.at, latestAt(state.messages.filter((m) => m.withId === action.message.withId)) + 1);
      return { ...state, messages: [...state.messages, { ...action.message, at }] };
    }
    case 'receiveMessage':
      return { ...state, messages: [...state.messages.filter((m) => m.id !== action.message.id), action.message] };
    case 'acceptChat':
      return state.acceptedIds.includes(action.withId) ? state : { ...state, acceptedIds: [...state.acceptedIds, action.withId] };
    case 'readChat': {
      // by the times of their messages, because this device's clock may be off
      const readAt = latestAt(state.messages.filter((m) => m.withId === action.withId && !m.mine));
      const before = state.chats.find((c) => c.withId === action.withId)?.readAt ?? 0;
      return readAt > before ? updateChat(state, action.withId, { readAt }) : state;
    }
    case 'deleteChat': {
      const clearedAt = latestAt(state.messages.filter((m) => m.withId === action.withId));
      return clearedAt === 0 ? state : updateChat(state, action.withId, { clearedAt });
    }
    case 'reportMessage':
      return state.reportedMessageIds.includes(action.messageId)
        ? state
        : { ...state, reportedMessageIds: [...state.reportedMessageIds, action.messageId] };
    case 'signOut':
      return { ...state, signedOut: true };
    case 'signIn':
      return { ...state, signedOut: false };
    case 'reset':
      return emptyState;
  }
}

/** The climbers a new account starts out friends with. */
export function crewAt(gymId: string, climbers: Climber[]): string[] {
  return climbers.filter((c) => c.gymId === gymId).map((c) => c.id);
}

/** Fill in what data saved by an older version of the app doesn't have. */
function upgrade(old: Partial<AppState>, climbers: Climber[]): AppState {
  const state = { ...emptyState, ...old };
  if (!state.profile) return state;
  const { name, gymId, username, bio, ...rest } = state.profile as Partial<Profile> & Pick<Profile, 'name' | 'gymId'>;
  return {
    ...state,
    profile: { ...rest, name, gymId, username: username ?? suggestUsername(name, climbers.map((c) => c.username)), bio: bio ?? '' },
    friendIds: old.friendIds ?? crewAt(gymId, climbers).filter((id) => !state.blockedIds.includes(id)),
  };
}

/** Read saved data back, refusing anything that doesn't look like ours. */
export function parseState(json: string | null, climbers: Climber[] = []): AppState | null {
  if (!json) return null;
  try {
    const data = JSON.parse(json);
    const ok =
      data?.version === 1 &&
      Array.isArray(data.sessions) &&
      Array.isArray(data.posts) &&
      Array.isArray(data.blockedIds) &&
      Array.isArray(data.reportedPostIds);
    return ok ? upgrade(data, climbers) : null;
  } catch {
    return null;
  }
}
