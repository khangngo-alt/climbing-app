import assert from 'node:assert/strict';
import { test } from 'node:test';

import { emptyState } from '../src/lib/logic.ts';
import { withoutSamples } from '../src/lib/withoutSamples.ts';
import type { AppState, Post } from '../src/types.ts';

const post = (id: string, authorId: string, gymId: string): Post => ({
  id, authorId, gymId, createdAt: 1, grade: 3, attempts: 1, sent: true, caption: '', music: { kind: 'none' }, bumps: [], comments: [],
});

test('made-up gyms and posts leave old saved data, and nothing of yours does', () => {
  const old: AppState = {
    ...emptyState,
    profile: { name: 'K', username: 'k', bio: '', gymId: 'harbor' },
    gyms: [{ id: 'typed-1', name: 'Real Gym' }],
    posts: [post('seed-1', 'maya', 'harbor'), post('a', 'me', 'elm'), post('b', 'me', 'typed-1')],
    sessions: [{ id: 's', gymId: 'mystic', startedAt: 1, problems: [{ id: 'p', grade: 3, attempts: [] }] }],
    trash: [{ post: post('c', 'me', 'harbor'), deletedAt: 1 }],
  };
  const now = withoutSamples(old);
  assert.equal(now.profile!.gymId, '');
  assert.deepEqual(now.posts, [post('a', 'me', ''), post('b', 'me', 'typed-1')]);
  assert.deepEqual(now.sessions, [{ ...old.sessions[0], gymId: '' }]);
  assert.equal(now.trash[0].post.gymId, '');
  assert.deepEqual(now.gyms, old.gyms);
  assert.deepEqual(withoutSamples(now), now, 'safe to run every time');
});
