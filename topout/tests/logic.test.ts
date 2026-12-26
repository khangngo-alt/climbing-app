// Run with: npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  bestClip,
  clock,
  computeStats,
  emptyState,
  isObjectionable,
  newAttempt,
  parseState,
  reducer,
  referencedVideos,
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
