// Run with: npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  bestClip,
  clampSegment,
  clampTrim,
  climbName,
  clock,
  computeStats,
  emptyState,
  gradeLabel,
  GRADES,
  isObjectionable,
  mostVisible,
  newAttempt,
  outcomeOf,
  parseSongs,
  parseState,
  reducer,
  referencedVideos,
  setOutcome,
  triesToSend,
  visiblePosts,
  weekStart,
  weekStreak,
  type Action,
} from '../src/lib/logic.ts';
import type { AppState, Post, Session } from '../src/types.ts';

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
  assert.equal(stats.pyramid[5], 1);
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
  s = run([{ type: 'deletePost', postId: 'x' }], s);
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

test('grades run from VB to V12+ and VB counts in the pyramid', () => {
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
  assert.deepEqual(stats.pyramid, { [-1]: 1 });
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

test('song segments stay 15 to 30 seconds and inside the song', () => {
  assert.deepEqual(clampSegment({ startTimeSec: 45, durationSec: 20 }, 200), { startTimeSec: 45, durationSec: 20 });
  assert.deepEqual(clampSegment({ startTimeSec: 195, durationSec: 99 }, 200), { startTimeSec: 170, durationSec: 30 });
  assert.deepEqual(clampSegment({ startTimeSec: -5, durationSec: 1 }, 200), { startTimeSec: 0, durationSec: 15 });
  assert.deepEqual(clampSegment({ startTimeSec: 4, durationSec: 20 }, 10), { startTimeSec: 0, durationSec: 10 });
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
  s = run([{ type: 'deletePost', postId: 'x' }], s);
  assert.ok(referencedVideos(s).has('cut.mp4'));
  s = run([{ type: 'deleteSession', sessionId: 's' }], s);
  assert.equal(referencedVideos(s).size, 0);
});

test('data saved before songs, trims and styles still loads', () => {
  const old: AppState = { ...emptyState, posts: [{ ...post('a', 'maya'), music: { kind: 'tag', title: 'Old song' } }] };
  assert.deepEqual(parseState(JSON.stringify(old)), old);
});
