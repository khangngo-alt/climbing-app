// Pure app logic: no React, no phone APIs. That makes it easy to test
// (see tests/logic.test.ts). Keep imports here type-only.
import type { AppState, Attempt, Comment, Post, Problem, Profile, Session, VideoRef } from '../types';

export const ME = 'me';
export const MAX_GRADE = 10;

export const emptyState: AppState = {
  version: 1,
  profile: null,
  sessions: [],
  activeSessionId: null,
  posts: [],
  blockedIds: [],
  reportedPostIds: [],
};

export function makeId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function newAttempt(sent: boolean, video?: VideoRef): Attempt {
  return { id: makeId(), at: Date.now(), sent, video };
}

// ------------------------------------------------------------------ labels

export function gradeLabel(grade: number): string {
  return grade >= MAX_GRADE ? 'V10+' : `V${grade}`;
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
  pyramid: number[]; // index = grade, value = sends
};

export function computeStats(sessions: Session[]): Stats {
  const pyramid: number[] = Array(MAX_GRADE + 1).fill(0);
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
        pyramid[problem.grade] += 1;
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
    pyramid,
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

/** Names of saved video files that something still points at. */
export function referencedVideos(state: AppState): Set<string> {
  const names = new Set<string>();
  const add = (v?: VideoRef) => {
    if (v?.kind === 'saved') names.add(v.name);
  };
  state.sessions.forEach((s) => s.problems.forEach((p) => p.attempts.forEach((a) => add(a.video))));
  state.posts.forEach((p) => add(p.video));
  return names;
}

// ------------------------------------------------------------------ state changes

export type Action =
  | { type: 'load'; state: AppState }
  | { type: 'onboard'; profile: Profile; seedPosts: Post[] }
  | { type: 'setProfile'; profile: Profile }
  | { type: 'startSession'; id: string; gymId: string; at: number }
  | { type: 'endSession'; at: number }
  | { type: 'deleteSession'; sessionId: string }
  | { type: 'addProblem'; id: string; grade: number; color: string }
  | { type: 'deleteProblem'; problemId: string }
  | { type: 'addAttempt'; problemId: string; attempt: Attempt }
  | { type: 'undoAttempt'; problemId: string }
  | { type: 'addPost'; post: Post }
  | { type: 'deletePost'; postId: string }
  | { type: 'toggleBump'; postId: string }
  | { type: 'addComment'; postId: string; comment: Comment }
  | { type: 'deleteComment'; postId: string; commentId: string }
  | { type: 'report'; postId: string }
  | { type: 'block'; climberId: string }
  | { type: 'unblock'; climberId: string }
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

export function reducer(state: AppState, action: Action): AppState {
  switch (action.type) {
    case 'load':
      return action.state;
    case 'onboard':
      return { ...state, profile: action.profile, posts: [...state.posts, ...action.seedPosts] };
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
      return { ...state, posts: [action.post, ...state.posts] };
    case 'deletePost':
      return { ...state, posts: state.posts.filter((p) => p.id !== action.postId) };
    case 'toggleBump':
      return updatePost(state, action.postId, (p) => ({
        ...p,
        bumps: p.bumps.includes(ME) ? p.bumps.filter((id) => id !== ME) : [...p.bumps, ME],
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
        : { ...state, blockedIds: [...state.blockedIds, action.climberId] };
    case 'unblock':
      return { ...state, blockedIds: state.blockedIds.filter((id) => id !== action.climberId) };
    case 'reset':
      return emptyState;
  }
}

/** Read saved data back, refusing anything that doesn't look like ours. */
export function parseState(json: string | null): AppState | null {
  if (!json) return null;
  try {
    const data = JSON.parse(json);
    const ok =
      data?.version === 1 &&
      Array.isArray(data.sessions) &&
      Array.isArray(data.posts) &&
      Array.isArray(data.blockedIds) &&
      Array.isArray(data.reportedPostIds);
    return ok ? (data as AppState) : null;
  } catch {
    return null;
  }
}
