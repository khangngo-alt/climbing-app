import assert from 'node:assert/strict';
import { test } from 'node:test';

import { myClimbs } from '../src/lib/grid.ts';
import type { Post, SavedDraft } from '../src/types.ts';

const post = (id: string, authorId: string, createdAt: number): Post => ({
  id, authorId, createdAt, gymId: '', grade: 3, attempts: 1, sent: true, caption: '', music: { kind: 'none' }, bumps: [], comments: [],
});
const draft = (id: string, savedAt: number): SavedDraft => ({
  id, savedAt, gymId: '', grade: 3, attempts: 1, sent: true, styles: [], caption: '', music: { kind: 'none' }, logged: false,
});

test('the grid shows my posts and drafts, newest first', () => {
  const posts = [post('old', 'me', 10), post('theirs', 'maya', 50), post('new', 'me', 40)];
  const climbs = myClimbs({ posts, drafts: [draft('d', 20)] }, 'me');
  assert.deepEqual(climbs.map((c) => [c.kind, c.id]), [['post', 'new'], ['draft', 'd'], ['post', 'old']]);
  assert.deepEqual(posts.map((p) => p.id), ['old', 'theirs', 'new'], 'the log itself keeps its order');
});

test('the grid keeps "Only me" posts, and is empty when there is nothing', () => {
  assert.equal(myClimbs({ posts: [{ ...post('p', 'me', 1), audience: 'me' }], drafts: [] }, 'me').length, 1);
  assert.deepEqual(myClimbs({ posts: [post('theirs', 'maya', 1)], drafts: [] }, 'me'), []);
});

test('pinned climbs come first, the newest pin on top', () => {
  const posts = [{ ...post('a', 'me', 10), pinnedAt: 100 }, post('b', 'me', 40), { ...post('c', 'me', 5), pinnedAt: 200 }];
  assert.deepEqual(myClimbs({ posts, drafts: [draft('d', 50)] }, 'me').map((c) => c.id), ['c', 'a', 'd', 'b']);
});
