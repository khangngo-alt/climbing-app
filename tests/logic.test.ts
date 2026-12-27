// Run with: npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  bandLevels,
  moveBars,
  moveEdge,
  nextLength,
  soundBars,
  bestClip,
  chatList,
  gymPosts,
  isRequest,
  mayWrite,
  messagesWith,
  clampSegment,
  cleanCode,
  clampTrim,
  climbName,
  clock,
  computeStats,
  crewAt,
  distanceKm,
  distanceLabel,
  emailProblem,
  emptyState,
  gradeLabel,
  GRADES,
  isObjectionable,
  leaderboard,
  likedBy,
  makeCode,
  mixArtists,
  mostVisible,
  newAttempt,
  outcomeOf,
  parseChart,
  PREVIEW_SEC,
  parseGyms,
  parseSongs,
  parseState,
  phoneProblem,
  postDate,
  reducer,
  referencedVideos,
  setOutcome,
  suggestUsername,
  trashDaysLeft,
  triesToSend,
  typedGym,
  usernameProblem,
  visiblePosts,
  weekStart,
  weekStreak,
  weeklyClimbs,
  type Action,
} from '../src/lib/logic.ts';
import type { Message, AppState, Climber, Group, Post, SavedDraft, Session, Song } from '../src/types.ts';

const run = (actions: Action[], from: AppState = emptyState) => actions.reduce(reducer, from);

const post = (id: string, authorId: string, gymId = 'harbor', createdAt = 0): Post => ({
  id, authorId, gymId, createdAt,
  grade: 3, color: 'Blue', attempts: 1, sent: true, caption: '', music: { kind: 'none' }, bumps: [], comments: [],
});

const sessionOn = (date: Date): Session => ({
  id: String(date.getTime()), gymId: 'harbor', startedAt: date.getTime(), endedAt: date.getTime() + 1,
  problems: [{ id: 'p', grade: 2, color: 'Red', attempts: [newAttempt(false)] }],
});

const started = () =>
  run([
    { type: 'startSession', id: 's1', gymId: 'harbor', at: 1000 },
    { type: 'addProblem', id: 'p1', grade: 5, color: 'Yellow' },
  ]);

test('logs attempts and finds the send', () => {
  const s = run(
    [
      { type: 'addAttempt', problemId: 'p1', attempt: newAttempt(false) },
      { type: 'addAttempt', problemId: 'p1', attempt: newAttempt(true) },
    ],
    started(),
  );
  assert.equal(triesToSend(s.sessions[0].problems[0]), 2);
  const stats = computeStats(s.sessions);
  assert.equal(stats.attempts, 2);
  assert.equal(stats.sends, 1);
  assert.equal(stats.flashes, 0);
  assert.equal(stats.sendRate, 100);
  assert.equal(stats.hardest, 5);
});

test('undo removes only the last attempt', () => {
  const s = run(
    [
      { type: 'addAttempt', problemId: 'p1', attempt: newAttempt(false) },
      { type: 'addAttempt', problemId: 'p1', attempt: newAttempt(true) },
      { type: 'undoAttempt', problemId: 'p1' },
    ],
    started(),
  );
  assert.equal(s.sessions[0].problems[0].attempts.length, 1);
  assert.equal(computeStats(s.sessions).sends, 0);
});

test('an empty session is thrown away, a used one is kept without empty problems', () => {
  assert.equal(run([{ type: 'endSession', at: 2000 }], started()).sessions.length, 0);
  const s = run(
    [
      { type: 'addProblem', id: 'p2', grade: 1, color: 'Red' },
      { type: 'addAttempt', problemId: 'p2', attempt: newAttempt(true) },
      { type: 'endSession', at: 2000 },
    ],
    started(),
  );
  assert.equal(s.activeSessionId, null);
  assert.deepEqual(s.sessions[0].problems.map((p) => p.id), ['p2']);
});

test('only one session can be running', () => {
  const s = run([{ type: 'startSession', id: 's2', gymId: 'elm', at: 5 }], started());
  assert.equal(s.activeSessionId, 's1');
  assert.equal(s.sessions.length, 1);
});

test('a clip stays referenced while a post or an attempt uses it', () => {
  const video = { kind: 'saved' as const, name: 'a.mov' };
  let s = run([{ type: 'addAttempt', problemId: 'p1', attempt: newAttempt(true, video) }], started());
  assert.deepEqual(bestClip(s.sessions[0].problems[0]), video);
  s = run([{ type: 'addPost', post: { ...post('x', 'me'), video } }, { type: 'deleteProblem', problemId: 'p1' }], s);
  assert.ok(referencedVideos(s).has('a.mov'));
  s = run([{ type: 'deletePost', postId: 'x', at: 0 }, { type: 'deleteForever', postId: 'x' }], s);
  assert.equal(referencedVideos(s).size, 0);
});

test('feed hides blocked and reported, newest first, filtered by gym', () => {
  const s: AppState = {
    ...emptyState,
    posts: [post('a', 'maya', 'harbor', 1), post('b', 'dev', 'harbor', 3), post('c', 'jules', 'elm', 2)],
  };
  assert.deepEqual(visiblePosts(s, null).map((p) => p.id), ['b', 'c', 'a']);
  assert.deepEqual(visiblePosts(s, 'harbor').map((p) => p.id), ['b', 'a']);
  const hidden = run([{ type: 'block', climberId: 'dev' }, { type: 'report', postId: 'a' }], s);
  assert.deepEqual(visiblePosts(hidden, null).map((p) => p.id), ['c']);
  assert.equal(run([{ type: 'unblock', climberId: 'dev' }], hidden).blockedIds.length, 0);
});

test('you cannot block yourself', () => {
  assert.equal(run([{ type: 'block', climberId: 'me' }]).blockedIds.length, 0);
});

test('fist bump toggles', () => {
  const s: AppState = { ...emptyState, posts: [post('a', 'maya')] };
  const once = run([{ type: 'toggleBump', postId: 'a' }], s);
  assert.deepEqual(once.posts[0].bumps, ['me']);
  assert.deepEqual(run([{ type: 'toggleBump', postId: 'a' }], once).posts[0].bumps, []);
});

test('week streak counts weeks, not days, and forgives the current week', () => {
  const wednesday = new Date(2026, 11, 23, 18); // Wed Dec 23 2026
  const now = wednesday.getTime();
  assert.equal(new Date(weekStart(now)).getDay(), 1); // Monday
  const sessions = [sessionOn(new Date(2026, 11, 15)), sessionOn(new Date(2026, 11, 8))];
  assert.equal(weekStreak(sessions, now), 2); // nothing yet this week
  assert.equal(weekStreak([...sessions, sessionOn(wednesday)], now), 3);
  assert.equal(weekStreak([sessionOn(new Date(2026, 11, 1))], now), 0);
});

test('word filter matches whole words only', () => {
  assert.ok(isObjectionable('what the FUCK'));
  assert.ok(isObjectionable('shit!'));
  assert.ok(!isObjectionable('Shitake mushrooms after the session'));
  assert.ok(!isObjectionable('great send'));
});

test('clock formatting', () => {
  assert.equal(clock(75), '1:15');
  assert.equal(clock(3725), '1:02:05');
});

test('damaged saved data is ignored', () => {
  assert.equal(parseState('{oops'), null);
  assert.equal(parseState(JSON.stringify({ version: 2 })), null);
  assert.deepEqual(parseState(JSON.stringify(emptyState)), emptyState);
});

test('grades run from VB to V12+ and VB counts as a send', () => {
  assert.deepEqual([GRADES[0], GRADES.at(-1)].map((g) => gradeLabel(g!)), ['VB', 'V12+']);
  assert.equal(gradeLabel(10), 'V10');
  assert.equal(climbName({ grade: 5, color: 'Green' }), 'V5 Green');
  assert.equal(climbName({ grade: 5 }), 'V5');
  const s = run([
    { type: 'startSession', id: 's', gymId: 'elm', at: 1 },
    { type: 'addProblem', id: 'p', grade: -1 },
    { type: 'addAttempt', problemId: 'p', attempt: newAttempt(true) },
  ]);
  const stats = computeStats(s.sessions);
  assert.equal(stats.sends, 1);
  assert.equal(stats.hardest, -1);
});

test('outcomes and attempt counts always agree', () => {
  assert.deepEqual(setOutcome('Flash', 7), { sent: true, attempts: 1 });
  assert.deepEqual(setOutcome('Send', 1), { sent: true, attempts: 2 });
  assert.deepEqual(setOutcome('Send', 5), { sent: true, attempts: 5 });
  assert.deepEqual(setOutcome('Attempt', 1), { sent: false, attempts: 1 });
  for (const o of ['Flash', 'Send', 'Attempt'] as const) assert.equal(outcomeOf(setOutcome(o, 3)), o);
});

test('trims stay 15 to 30 seconds and inside the clip', () => {
  assert.deepEqual(clampTrim({ startSec: 0, endSec: 30 }, 60), { startSec: 0, endSec: 30 });
  assert.deepEqual(clampTrim({ startSec: 20, endSec: 30 }, 60), { startSec: 20, endSec: 35 }); // pushes the end
  assert.deepEqual(clampTrim({ startSec: 58, endSec: 60 }, 60), { startSec: 45, endSec: 60 });
  assert.deepEqual(clampTrim({ startSec: 0, endSec: 50 }, 60, 'end'), { startSec: 20, endSec: 50 }); // pulls the start
  assert.deepEqual(clampTrim({ startSec: 10, endSec: 12 }, 60, 'end'), { startSec: 0, endSec: 15 });
  assert.deepEqual(clampTrim({ startSec: 0, endSec: 30 }, 20), { startSec: 0, endSec: 20 });
  assert.deepEqual(clampTrim({ startSec: 3, endSec: 5 }, 8), { startSec: 0, endSec: 8 }); // short clips stay whole
});

test('song segments stay 5 to 30 seconds and inside the song', () => {
  assert.deepEqual(clampSegment({ startTimeSec: 45, durationSec: 20 }, 200), { startTimeSec: 45, durationSec: 20 });
  assert.deepEqual(clampSegment({ startTimeSec: 195, durationSec: 99 }, 200), { startTimeSec: 170, durationSec: 30 });
  assert.deepEqual(clampSegment({ startTimeSec: -5, durationSec: 1 }, 200), { startTimeSec: 0, durationSec: 5 });
  assert.deepEqual(clampSegment({ startTimeSec: 28, durationSec: 15 }, PREVIEW_SEC), { startTimeSec: 15, durationSec: 15 });
  assert.deepEqual(clampSegment({ startTimeSec: 8.34, durationSec: 5 }, PREVIEW_SEC), { startTimeSec: 8.3, durationSec: 5 }); // smooth to drag
  assert.deepEqual(clampSegment({ startTimeSec: 4, durationSec: 20 }, 10), { startTimeSec: 0, durationSec: 10 });
});

test('dragging one edge of a song part leaves the other where it is', () => {
  const part = { startTimeSec: 10, durationSec: 15 };
  assert.deepEqual(moveEdge(part, 'start', 4, 30), { startTimeSec: 4, durationSec: 21 });
  assert.deepEqual(moveEdge(part, 'end', 20.2, 30), { startTimeSec: 10, durationSec: 10 });
  assert.deepEqual(moveEdge(part, 'start', 24, 30), { startTimeSec: 20, durationSec: 5 }); // no shorter than 5 seconds
  assert.deepEqual(moveEdge(part, 'end', 0, 30), { startTimeSec: 10, durationSec: 5 });
  assert.deepEqual(moveEdge(part, 'start', -9, 30), { startTimeSec: 0, durationSec: 25 });
  assert.deepEqual(moveEdge(part, 'end', 99, 30), { startTimeSec: 10, durationSec: 20 });
  assert.deepEqual(moveEdge({ startTimeSec: 60, durationSec: 15 }, 'end', 200, 200), { startTimeSec: 60, durationSec: 30 }); // no longer than 30
  assert.deepEqual(moveEdge({ startTimeSec: 60, durationSec: 15 }, 'start', 0, 200), { startTimeSec: 45, durationSec: 30 });
  assert.deepEqual(moveEdge({ startTimeSec: 2, durationSec: 8 }, 'end', 30, 12), { startTimeSec: 2, durationSec: 10 }); // a short song
  assert.deepEqual(moveEdge({ startTimeSec: 0, durationSec: 4 }, 'end', 2, 4), { startTimeSec: 0, durationSec: 4 });
});

test('tapping the length steps through the ones that fit', () => {
  assert.deepEqual([5, 10, 15, 22, 30].map((n) => nextLength(n, 30)), [10, 15, 30, 30, 10]);
  assert.equal(nextLength(15, 20), 10);
  assert.equal(nextLength(6, 6), 6);
});

test('sound becomes bars measured against its loudest part', () => {
  assert.deepEqual(soundBars([0, 0, 0.5, -0.5, 0.25, 0.25], 3), [0, 1, 0.5]);
  assert.deepEqual(soundBars(new Float32Array(100), 4), [0, 0, 0, 0]);
  assert.equal(soundBars([1], 5).length, 5); // fewer samples than bars
  assert.ok(soundBars([1], 5).every((n) => n >= 0 && n <= 1));
});

test('song search keeps only songs we can play', () => {
  const good = {
    trackId: 7, trackName: 'Up', artistName: 'Band', previewUrl: 'https://a/p.m4a', trackTimeMillis: 200500,
    artworkUrl100: 'https://a/100x100bb.jpg', trackViewUrl: 'https://music.apple.com/x',
  };
  assert.deepEqual(parseSongs({ results: [good, good, { ...good, trackId: 8, previewUrl: undefined }, null] }), [
    {
      songId: '7', title: 'Up', artist: 'Band', artworkUrl: 'https://a/200x200bb.jpg', previewUrl: 'https://a/p.m4a',
      storeUrl: 'https://music.apple.com/x', lengthSec: 200,
    },
  ]);
  assert.deepEqual(parseSongs({}), []);
  assert.deepEqual(parseSongs(null), []);
});

test('the clip most on screen plays, or none', () => {
  assert.equal(mostVisible([['a', 0.7], ['b', 0.9]]), 'b');
  assert.equal(mostVisible([['a', 1], ['b', 1]]), 'a');
  assert.equal(mostVisible([['a', 0.5], ['b', 0.3]]), null);
  assert.equal(mostVisible([]), null);
});

test('posting a climb logs it in the right session', () => {
  const morning = new Date(2026, 11, 26, 9).getTime();
  const evening = new Date(2026, 11, 26, 19).getTime();
  const climb = (id: string, at: number, gymId = 'harbor'): Action => ({
    type: 'postClimb',
    post: { ...post(id, 'me', gymId, at), attempts: 3, video: { kind: 'saved', name: `${id}.mp4`, trim: { startSec: 2, endSec: 20 } } },
    problemId: `p-${id}`,
    sessionId: `s-${id}`,
  });

  let s = run([climb('a', morning)]); // nothing yet: a new, already finished session
  assert.equal(s.posts.length, 1);
  assert.equal(s.activeSessionId, null);
  assert.deepEqual(s.sessions[0].problems[0].attempts.map((a) => a.sent), [false, false, true]);
  assert.equal(computeStats(s.sessions).attempts, 3);

  s = run([climb('b', evening)], s); // same day and gym: same session
  assert.deepEqual(s.sessions.map((x) => x.id), ['s-a']);
  s = run([climb('c', evening, 'elm')], s); // another gym: its own
  assert.deepEqual(s.sessions.map((x) => x.id), ['s-c', 's-a']);

  s = run([{ type: 'startSession', id: 'live', gymId: 'harbor', at: evening }, climb('d', evening)], s);
  assert.equal(s.sessions.find((x) => x.id === 'live')?.problems[0].id, 'p-d'); // running session wins
  assert.equal(s.activeSessionId, 'live');
});

test('a trimmed clip is kept until both its post and its log entry are gone', () => {
  const video = { kind: 'saved' as const, name: 'cut.mp4', trim: { startSec: 1, endSec: 16 } };
  let s = run([{ type: 'postClimb', post: { ...post('x', 'me'), video }, problemId: 'p', sessionId: 's' }]);
  s = run([{ type: 'deletePost', postId: 'x', at: 0 }, { type: 'deleteForever', postId: 'x' }], s);
  assert.ok(referencedVideos(s).has('cut.mp4'));
  s = run([{ type: 'deleteSession', sessionId: 's' }], s);
  assert.equal(referencedVideos(s).size, 0);
});

test('data saved before songs, trims and styles still loads', () => {
  const old: AppState = { ...emptyState, posts: [{ ...post('a', 'maya'), music: { kind: 'tag', title: 'Old song' } }] };
  assert.deepEqual(parseState(JSON.stringify(old)), old);
});

const climber = (id: string, weekClimbs: number, gymId = 'harbor'): Climber => ({
  id, name: id, username: `${id}_climbs`, gymId, weekSessions: 1, weekClimbs, hardest: 3,
});
const group = (id: string, memberIds: string[]): Group => ({ id, name: id, gymId: 'harbor', code: 'ABC234', memberIds, mine: false });

test('usernames follow the rules and must be free', () => {
  const taken = ['maya.climbs'];
  assert.equal(usernameProblem('khang_1.2', taken), null);
  for (const bad of ['ab', 'a'.repeat(21), 'Khang', 'has space', 'emoji🙂', 'shit_king', 'maya.climbs']) {
    assert.notEqual(usernameProblem(bad, taken), null, bad);
  }
  assert.notEqual(usernameProblem('maya.climbs', ['Maya.Climbs']), null); // capitals don't make it different
});

test('suggested usernames are always usable', () => {
  assert.equal(suggestUsername('José Núñez', []), 'josenunez');
  assert.equal(suggestUsername('Khang', ['khang', 'khang2']), 'khang3');
  for (const name of ['K', '攀岩', 'shit', 'x'.repeat(40), '']) assert.equal(usernameProblem(suggestUsername(name, []), []), null, name);
});

test('the leaderboard counts climbs since Monday', () => {
  const now = new Date(2026, 11, 23, 18).getTime(); // a Wednesday
  const monday = sessionOn(new Date(2026, 11, 21));
  const sunday = sessionOn(new Date(2026, 11, 20, 23, 59));
  assert.equal(weeklyClimbs([monday, sunday], now), 1);

  const climbers = [climber('a', 9), climber('b', 1), climber('c', 5), climber('stranger', 99)];
  const s: AppState = { ...emptyState, sessions: [monday], friendIds: ['a', 'b'], groups: [group('g', ['b', 'c'])] };
  // friends and group members count once each; a tie goes to you
  assert.deepEqual(leaderboard(s, climbers, now).map((r) => [r.rank, r.id, r.climbs]), [[1, 'a', 9], [2, 'c', 5], [3, 'me', 1], [4, 'b', 1]]);
  assert.deepEqual(leaderboard(s, climbers, now, 1).map((r) => r.id), ['a', 'me']); // you always show
  assert.deepEqual(leaderboard({ ...s, blockedIds: ['a', 'c'] }, climbers, now).map((r) => r.id), ['me', 'b']);
});

test('invite codes survive being typed or pasted badly', () => {
  for (let i = 0; i < 50; i++) {
    const code = makeCode();
    assert.match(code, /^[A-HJKMNP-Z2-9]{6}$/);
    assert.equal(cleanCode(` ${code.toLowerCase().slice(0, 3)}-${code.slice(3)} `), code);
  }
});

test('friends and groups', () => {
  let s = run([
    { type: 'addFriend', climberId: 'maya' },
    { type: 'addFriend', climberId: 'maya' },
    { type: 'addFriend', climberId: 'me' },
    { type: 'addFriend', climberId: 'dev' },
  ]);
  assert.deepEqual(s.friendIds, ['maya', 'dev']);
  s = run([{ type: 'block', climberId: 'maya' }, { type: 'unblock', climberId: 'maya' }], s);
  assert.deepEqual(s.friendIds, ['dev']); // unblocking doesn't make you friends again
  assert.deepEqual(run([{ type: 'removeFriend', climberId: 'dev' }], s).friendIds, []);

  s = run([{ type: 'joinGroup', group: group('g', []) }, { type: 'joinGroup', group: group('g', []) }], s);
  assert.equal(s.groups.length, 1);
  assert.equal(run([{ type: 'leaveGroup', groupId: 'g' }], s).groups.length, 0);
});

test("a draft's clip is kept through saving, editing and posting", () => {
  const video = { kind: 'saved' as const, name: 'draft.mp4' };
  const draft: SavedDraft = {
    id: 'd', savedAt: 1, video, grade: 4, sent: false, attempts: 2, styles: [], music: { kind: 'none' }, caption: '', gymId: 'harbor', logged: false,
  };
  const saved = run([{ type: 'saveDraft', draft }]);
  assert.ok(referencedVideos(saved).has('draft.mp4'));
  assert.equal(computeStats(saved.sessions).attempts, 0); // not in your stats yet

  const edited = run([{ type: 'saveDraft', draft: { ...draft, caption: 'better' } }], saved);
  assert.deepEqual(edited.drafts.map((d) => d.caption), ['better']);

  const posted = run([{ type: 'postClimb', post: { ...post('x', 'me'), video }, problemId: 'p', sessionId: 's', draftId: 'd' }], edited);
  assert.equal(posted.drafts.length, 0);
  assert.ok(referencedVideos(posted).has('draft.mp4'));
  const shared = run([{ type: 'addPost', post: { ...post('x', 'me'), video }, draftId: 'd' }], edited);
  assert.equal(shared.drafts.length, 0);
  // posting something else leaves drafts alone
  assert.equal(run([{ type: 'addPost', post: post('y', 'me') }], edited).drafts.length, 1);

  assert.equal(referencedVideos(run([{ type: 'deleteDraft', draftId: 'd' }], edited)).size, 0);
});

test('accounts from before usernames, friends and drafts are upgraded', () => {
  const climbers = [climber('maya', 1), climber('dev', 1), climber('jules', 1, 'elm')];
  const { friendIds: _f, groups: _g, drafts: _d, ...before } = emptyState;
  const old = { ...before, profile: { name: 'Khang', gymId: 'harbor' }, blockedIds: ['dev'], posts: [post('a', 'maya')] };
  const s = parseState(JSON.stringify(old), climbers)!;
  assert.deepEqual(s.profile, { name: 'Khang', username: 'khang', bio: '', gymId: 'harbor' });
  assert.deepEqual(s.friendIds, ['maya']); // the gym's crew, minus anyone blocked
  assert.deepEqual([s.groups, s.drafts], [[], []]);
  assert.deepEqual(s.posts, old.posts);
  // once upgraded it stays as it is, even with no friends left
  const lonely = { ...s, friendIds: [] };
  assert.deepEqual(parseState(JSON.stringify(lonely), climbers), lonely);
  assert.deepEqual(crewAt('elm', climbers), ['jules']);
});

test('editing a post updates its log entry too', () => {
  const old = { kind: 'saved' as const, name: 'old.mp4' };
  const fresh = { kind: 'saved' as const, name: 'new.mp4', coverSec: 3 };
  const changes = { grade: 7, color: 'Red', sent: true, attempts: 4, styles: [], video: fresh, caption: 'hi', music: { kind: 'none' as const } };
  const before = run([{ type: 'postClimb', post: { ...post('x', 'me'), video: old }, problemId: 'p', sessionId: 's' }]);
  const s = run([{ type: 'toggleBump', postId: 'x' }, { type: 'editPost', postId: 'x', changes, sessionId: 'n' }], before);
  assert.equal(s.posts[0].caption, 'hi');
  assert.deepEqual(s.posts[0].bumps, ['me']); // reactions stay
  const problem = s.sessions[0].problems[0];
  assert.deepEqual([problem.grade, problem.color, problem.attempts.length, triesToSend(problem)], [7, 'Red', 4, 4]);
  assert.deepEqual([...referencedVideos(s)], ['new.mp4']); // the replaced clip can be deleted

  assert.equal(run([{ type: 'editPost', postId: 'gone', changes, sessionId: 'n' }], before), before);
});

test('editing a post never drops attempts logged since', () => {
  let s = run([
    { type: 'startSession', id: 'live', gymId: 'harbor', at: 1 },
    { type: 'postClimb', post: post('x', 'me'), problemId: 'p', sessionId: 's' },
    { type: 'addAttempt', problemId: 'p', attempt: newAttempt(false) },
  ]);
  s = run([{ type: 'editPost', postId: 'x', changes: { ...post('x', 'me'), grade: 8, attempts: 9 }, sessionId: 'n' }], s);
  assert.equal(s.sessions[0].problems[0].attempts.length, 2);
  assert.equal(s.sessions[0].problems[0].grade, 8);
});

test('changing the gym of a post corrects the log too', () => {
  const at = (id: string, gymId: string): Post => ({ ...post(id, 'me'), gymId });
  const move = (s: AppState, gymId: string) => {
    const x = s.posts.find((p) => p.id === 'x')!;
    return run([{ type: 'editPost', postId: 'x', changes: { ...x, gymId }, sessionId: 'new' }], s);
  };
  const where = (s: AppState) => Object.fromEntries(s.sessions.map((x) => [x.id, [x.gymId, ...x.problems.map((p) => p.id)]]));
  const one = run([{ type: 'postClimb', post: at('x', 'a'), problemId: 'px', sessionId: 's1' }]);
  const moved = move(one, 'b');
  assert.equal(moved.posts[0].gymId, 'b');
  assert.deepEqual(where(moved), { s1: ['b', 'px'] }); // alone in its session, so the session moves

  const two = run([{ type: 'postClimb', post: at('y', 'a'), problemId: 'py', sessionId: 's2' }], one);
  assert.deepEqual(where(move(two, 'b')), { s1: ['a', 'py'], new: ['b', 'px'] }); // the other climb stays
  const three = run([{ type: 'postClimb', post: at('z', 'b'), problemId: 'pz', sessionId: 's3' }], two);
  assert.deepEqual(where(move(three, 'b')), { s1: ['a', 'py'], s3: ['b', 'pz', 'px'] }); // joins that day's session there
  assert.deepEqual(where(move(three, 'a')), where(three));

  const live = run([{ type: 'startSession', id: 'live', gymId: 'a', at: 1 }, { type: 'postClimb', post: at('x', 'a'), problemId: 'px', sessionId: 's' }]);
  assert.deepEqual([move(live, 'b').posts[0].gymId, where(move(live, 'b'))], ['b', { live: ['a', 'px'] }]);
});

test('the likes line names a friend first and only counts real likes', () => {
  const who = { friendIds: ['maya'], blockedIds: ['sam'] };
  assert.equal(likedBy({ bumps: [] }, who), null);
  assert.equal(likedBy({ bumps: ['sam'] }, who), null); // blocked
  assert.deepEqual(likedBy({ bumps: ['jules', 'me', 'maya', 'sam'] }, who), { id: 'maya', others: 2 });
  assert.deepEqual(likedBy({ bumps: ['jules', 'me'] }, who), { id: 'me', others: 1 });
  assert.deepEqual(likedBy({ bumps: ['jules'] }, who), { id: 'jules', others: 0 });
});

test('post dates are relative for a week', () => {
  const then = new Date(2026, 11, 26, 12).getTime();
  const day = 24 * 60 * 60 * 1000;
  assert.equal(postDate(then, then + 2 * 60 * 60 * 1000), '2h ago');
  assert.equal(postDate(then, then + 6 * day), '6d ago');
  assert.equal(postDate(then, then + 7 * day), 'Dec 26, 2026');
});

const row = (trackId: number, trackName: string, artistName: string) => ({
  wrapperType: 'track', trackId, trackName, artistName, trackTimeMillis: 200000, previewUrl: `https://a.test/${trackId}`,
});

test('several artists become one mixed list', () => {
  const data = {
    results: [
      { wrapperType: 'artist', artistName: 'Ada' },
      row(1, 'One', 'Ada'), row(2, 'One (Remix)', 'Ada'), row(3, 'Guest', 'Someone'), row(4, 'Two', 'Ada & Bo'),
      { wrapperType: 'artist', artistName: 'Bo' },
      row(5, 'Three', 'Bo'),
    ],
  };
  assert.deepEqual(mixArtists(data).map((s) => s.songId), ['1', '5', '4']);
  assert.equal(mixArtists(data, 1).length, 2);
  for (const bad of [null, {}, { results: [null, 3, row(9, 'Orphan', 'X')] }]) assert.deepEqual(mixArtists(bad), []);
});

test('the chart gives song ids in order, minus holiday music', () => {
  const entry = (id: string, name: string, term: string) => ({
    id: { attributes: { 'im:id': id } }, 'im:name': { label: name }, category: { attributes: { term } },
  });
  const entries = [entry('1', 'Loud', 'Rock'), entry('2', 'Bells', 'Holiday'), entry('3', 'Happy Xmas', 'Rock'), entry('4', 'Fast', 'Pop'), {}];
  assert.deepEqual(parseChart({ feed: { entry: entries } }), ['1', '4']);
  assert.deepEqual(parseChart({ feed: {} }), []);
});

test('beat levels follow each part of the sound', () => {
  assert.deepEqual(bandLevels(new Uint8Array(256)), [0, 0, 0, 0]);
  assert.deepEqual(bandLevels(new Uint8Array(256).fill(255)), [1, 1, 1, 1]);
  const bass = bandLevels(new Uint8Array(256).fill(255, 0, 5));
  assert.deepEqual(bass, [1, 0, 0, 0]);
  assert.ok(bandLevels(new Uint8Array(8)).every((n) => n === 0)); // few bins: no dividing by zero
});

test('beat bars: quiet highs still move, silence stays still, and drops ease out', () => {
  let bars = moveBars([], [0.9, 0.05]);
  for (let i = 0; i < 20; i++) bars = moveBars(bars, [0.9, 0.05]);
  assert.ok(bars.every((b) => b.height > 0.95 && b.height <= 1)); // each against its own peak
  const [dropped] = moveBars(bars, [0, 0]);
  assert.ok(dropped.height > 0.7 && dropped.height < bars[0].height);
  let quiet = moveBars([], [0, 0.001]);
  for (let i = 0; i < 20; i++) quiet = moveBars(quiet, [0, 0.001]);
  assert.ok(quiet.every((b) => b.height < 0.05));
});

test('nearby gyms are sorted by distance, without duplicates or nameless places', () => {
  const here = { lat: 42.36, lon: -71.06 };
  const data = {
    elements: [
      { type: 'way', id: 1, center: { lat: 42.5, lon: -71.06 }, tags: { name: 'Far' } },
      { type: 'node', id: 2, lat: 42.37, lon: -71.06, tags: { name: 'Near' } },
      { type: 'way', id: 3, center: { lat: 42.3701, lon: -71.06 }, tags: { name: 'Near' } }, // same place, drawn twice
      { type: 'node', id: 4, lat: 42.37, lon: -71.06, tags: {} },
      { type: 'node', id: 5, tags: { name: 'Nowhere' } },
    ],
  };
  const gyms = parseGyms(data, here);
  assert.deepEqual(gyms.map((g) => [g.id, g.name]), [['osm-node-2', 'Near'], ['osm-way-1', 'Far']]);
  assert.ok(Math.abs(gyms[0].km - 1.11) < 0.01);
  assert.deepEqual(parseGyms(null, here), []);
  assert.ok(Math.abs(distanceKm({ lat: 51.5, lon: 0 }, { lat: 48.86, lon: 2.35 }) - 338) < 5); // London to Paris
  assert.deepEqual([distanceLabel(1.609344, true), distanceLabel(0.01, false), distanceLabel(32.4, false)], ['1.0 mi', '0.1 km', '32 km']);
});

test('saved songs and added gyms', () => {
  const song: Song = { songId: '1', title: 'A', artist: 'B', artworkUrl: '', previewUrl: 'https://a.test/1', lengthSec: 200 };
  const clip = { kind: 'saved' as const, name: 'keep.mp4' };
  let s = run([
    { type: 'addPost', post: { ...post('x', 'me'), video: clip } },
    { type: 'toggleSavedSong', song },
    { type: 'toggleSavedSong', song: { ...song, songId: '2' } },
    { type: 'addGym', gym: typedGym('  My   Garage ') },
    { type: 'addGym', gym: typedGym('my garage') },
  ]);
  assert.deepEqual(s.savedSongs.map((x) => x.songId), ['2', '1']);
  assert.deepEqual(s.gyms, [{ id: 'typed-my garage', name: 'My Garage' }]);
  s = run([{ type: 'toggleSavedSong', song }], s);
  assert.deepEqual(s.savedSongs.map((x) => x.songId), ['2']);
  assert.deepEqual([...referencedVideos(s)], ['keep.mp4']);
  assert.deepEqual(parseState(JSON.stringify(s)), s);

  // saved before these existed
  const { savedSongs: _, gyms: __, ...old } = s;
  assert.deepEqual([parseState(JSON.stringify(old))?.savedSongs, parseState(JSON.stringify(old))?.gyms], [[], []]);
});

test('a deleted post keeps its clip until it leaves the trash', () => {
  const day = 24 * 60 * 60 * 1000;
  const mine = (id: string): Post => ({ ...post(id, 'me'), video: { kind: 'saved', name: `${id}.mp4` } });
  const clips = (s: AppState) => [...referencedVideos(s)].sort();
  const s = run([
    { type: 'addPost', post: mine('a') },
    { type: 'addPost', post: mine('b') },
    { type: 'deletePost', postId: 'a', at: 0 },
    { type: 'deletePost', postId: 'b', at: 10 * day },
    { type: 'deletePost', postId: 'gone', at: 0 },
  ]);
  assert.deepEqual([s.posts.length, s.trash.map((t) => t.post.id)], [0, ['b', 'a']]);
  assert.deepEqual(clips(s), ['a.mp4', 'b.mp4']);

  const restored = run([{ type: 'restorePost', postId: 'a' }, { type: 'restorePost', postId: 'a' }], s);
  assert.deepEqual(restored.posts, [mine('a')]); // exactly as it was, and only once
  assert.deepEqual(clips(restored), ['a.mp4', 'b.mp4']);

  assert.deepEqual([trashDaysLeft(0, 0), trashDaysLeft(0, 29.5 * day), trashDaysLeft(0, 30 * day), trashDaysLeft(0, 99 * day)], [30, 1, 0, 0]);
  assert.equal(run([{ type: 'emptyOldTrash', now: 29 * day }], s), s);
  assert.deepEqual(clips(run([{ type: 'emptyOldTrash', now: 30 * day }], s)), ['b.mp4']);
  assert.deepEqual(clips(run([{ type: 'deleteForever', postId: 'b' }], s)), ['a.mp4']);
});

test('liking a comment toggles, and leaves the others alone', () => {
  const comment = (id: string) => ({ id, authorId: 'maya', text: 'hi', at: 1 });
  const like: Action = { type: 'toggleCommentLike', postId: 'x', commentId: 'c1' };
  const s = run([{ type: 'addPost', post: { ...post('x', 'me'), comments: [comment('c1'), comment('c2')] } }, like]);
  assert.deepEqual(s.posts[0].comments.map((c) => c.likes), [['me'], undefined]);
  assert.deepEqual(run([like], s).posts[0].comments[0].likes, []);
});

test('signing out hides everything and loses nothing', () => {
  const s = started();
  const out = run([{ type: 'signOut' }], s);
  assert.deepEqual(out, { ...s, signedOut: true });
  assert.deepEqual(parseState(JSON.stringify(out)), { ...out, ...parseState(JSON.stringify(out)), signedOut: true });
  assert.deepEqual(run([{ type: 'signIn' }], out), s);
});

test('email and phone are optional but must look right', () => {
  for (const ok of ['', 'a@b.co', 'first.last+tag@mail.example.com']) assert.equal(emailProblem(ok), null, ok);
  for (const bad of ['a', 'a@b', 'a b@c.com', '@b.co']) assert.ok(emailProblem(bad), bad);
  for (const ok of ['', '555 0100 22', '+1 (555) 010-0222', '+44 20 7946 0958']) assert.equal(phoneProblem(ok), null, ok);
  for (const bad of ['123', 'call me', '1234567890123456', '555-0100 ext 5']) assert.ok(phoneProblem(bad), bad);
});

test('profile extras survive a reload, and older saves get an empty trash', () => {
  const profile = { name: 'K', username: 'kay', bio: '', gymId: 'harbor', photo: 'data:image/jpeg;base64,x', email: 'a@b.co', phone: '5550100' };
  const s = run([{ type: 'onboard', profile, seedPosts: [], friendIds: [] }]);
  assert.deepEqual(parseState(JSON.stringify(s)), s);
  const { trash: _, signedOut: __, ...old } = s;
  assert.deepEqual(parseState(JSON.stringify(old)), s);
});

test('a pin survives editing, deleting and restoring, until you take it off', () => {
  const mine: Post = { ...post('x', 'me'), music: { kind: 'none' } };
  const { id: _, ...changes } = mine;
  let s = run([
    { type: 'pinPost', postId: 'x', at: 5 },
    { type: 'editPost', postId: 'x', changes: { ...changes, grade: 9 }, sessionId: 'n' },
    { type: 'deletePost', postId: 'x', at: 1 },
    { type: 'restorePost', postId: 'x' },
  ], { ...emptyState, posts: [mine] });
  assert.equal(s.posts[0].pinnedAt, 5);
  assert.equal(s.posts[0].grade, 9);
  s = run([{ type: 'pinPost', postId: 'x', at: null }], s);
  assert.equal('pinnedAt' in s.posts[0], false);
});

test('the gym page: filmed at my gym by anyone, or by its climbers anywhere', () => {
  const climbers = [{ id: 'bo', gymId: 'home' }, { id: 'cy', gymId: 'far' }] as Climber[];
  const state: AppState = {
    ...emptyState,
    profile: { name: 'K', username: 'kkk', bio: '', gymId: 'home' },
    posts: [
      post('visitor', 'cy', 'home', 5), post('local', 'bo', 'far', 4), post('mine', 'me', 'far', 3), post('neither', 'cy', 'far', 9),
      { ...post('private', 'me', 'home', 8), audience: 'me' }, post('blocked', 'dee', 'home', 7),
    ],
    blockedIds: ['dee'],
  };
  assert.deepEqual(gymPosts(state, climbers).map((p) => p.id), ['visitor', 'local', 'mine']);
  assert.deepEqual(gymPosts({ ...state, profile: { ...state.profile!, gymId: '' } }, climbers), []);
});

const msg = (id: string, withId: string, mine: boolean, at: number): Message => ({ id, withId, mine, text: id, at });

test('conversations: latest first, unread, requests, blocked ones hidden', () => {
  let s: AppState = {
    ...emptyState,
    friendIds: ['ana'],
    blockedIds: ['eve'],
    messages: [msg('b1', 'bo', false, 30), msg('a2', 'ana', false, 20), msg('a1', 'ana', true, 10), msg('e', 'eve', false, 99), msg('a3', 'ana', false, 25)],
  };
  assert.deepEqual(chatList(s).map((c) => [c.withId, c.last.id, c.unread, c.request]), [['bo', 'b1', 1, true], ['ana', 'a3', 2, false]]);
  assert.deepEqual(messagesWith(s, 'ana').map((m) => m.id), ['a1', 'a2', 'a3']);
  s = run([{ type: 'readChat', withId: 'ana' }], s);
  assert.equal(chatList(s)[1].unread, 0);
  assert.equal(run([{ type: 'readChat', withId: 'ana' }], s), s, 'reading again changes nothing');
  assert.equal(isRequest(run([{ type: 'acceptChat', withId: 'bo' }], s), 'bo'), false);
  assert.equal(isRequest(run([{ type: 'addFriend', climberId: 'bo' }], s), 'bo'), false);
  assert.equal(isRequest(run([{ type: 'sendMessage', message: msg('r', 'bo', true, 1) }], s), 'bo'), false);
});

test('a stranger can be sent one message until they open up', () => {
  assert.equal(mayWrite(emptyState, 'bo'), true);
  const s = run([{ type: 'sendMessage', message: msg('1', 'bo', true, 5) }]);
  assert.equal(mayWrite(s, 'bo'), false);
  assert.equal(mayWrite({ ...s, openTo: ['bo'] }, 'bo'), true);
  assert.equal(mayWrite(run([{ type: 'receiveMessage', message: msg('2', 'bo', false, 6) }], s), 'bo'), true);
});

test('deleting a conversation hides it until something new arrives; clocks may be off', () => {
  let s = run([{ type: 'receiveMessage', message: msg('1', 'bo', false, 500) }, { type: 'sendMessage', message: msg('2', 'bo', true, 100) }]);
  assert.deepEqual(messagesWith(s, 'bo').map((m) => m.id), ['1', '2'], 'an answer comes after what it answers');
  s = run([{ type: 'receiveMessage', message: msg('2', 'bo', true, 600) }], s);
  assert.equal(s.messages.length, 2, 'the server’s copy replaces mine');
  s = run([{ type: 'deleteChat', withId: 'bo' }], s);
  assert.deepEqual(chatList(s), []);
  s = run([{ type: 'receiveMessage', message: msg('3', 'bo', false, 700) }], s);
  assert.deepEqual(messagesWith(s, 'bo').map((m) => m.id), ['3']);
});

test('data saved before messages existed still loads', () => {
  const { messages: _m, chats: _c, acceptedIds: _a, openTo: _o, notInFeed: _n, reportedMessageIds: _r, ...old } = emptyState;
  assert.deepEqual(parseState(JSON.stringify(old)), emptyState);
});
