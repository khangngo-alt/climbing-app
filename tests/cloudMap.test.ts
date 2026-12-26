import assert from 'node:assert/strict';
import { test } from 'node:test';

import { bringOver, cloudData, draftFrom, draftRow, gymBook, hasOwnData, leftBehind, mixIds, opsFor, peopleIn, postFrom, postRow, type CloudOp, type Fetched } from '../src/lib/cloudMap.ts';
import { clipsToUpload, emptyState, makeId, reducer, referencedFiles, referencedVideos, weeklyShared, type Action } from '../src/lib/logic.ts';
import type { AppState, Music, Post, SavedDraft, Song, VideoRef } from '../src/types.ts';

const UID = 'aaaaaaaa-0000-4000-8000-000000000000';
const BO = 'bbbbbbbb-0000-4000-8000-000000000000';
const WALL = { id: 'osm-node-1', name: 'The Wall' };
const state: AppState = { ...emptyState, profile: { name: 'Ana', username: 'ana', bio: '', gymId: WALL.id }, gyms: [WALL] };

const post = (extra: Partial<Post> = {}): Post => ({
  id: makeId(), authorId: 'me', gymId: WALL.id, createdAt: 1_700_000_000_000, grade: 4, color: 'Blue', attempts: 2, sent: true,
  styles: ['Slab'], taggedIds: [BO], audience: 'friends', caption: 'hi', music: { kind: 'none' }, bumps: [], comments: [], ...extra,
});
const song: Song = { songId: '1', title: 'T', artist: 'A', artworkUrl: 'https://is1-ssl.mzstatic.com/a.jpg', previewUrl: 'https://audio-ssl.itunes.apple.com/a.m4a', lengthSec: 200 };
const ops = (from: AppState, ...actions: Action[]) => opsFor(from, actions.reduce(reducer, from), UID, referencedFiles);
const brief = (list: CloudOp[]) => list.map((o) => (o.op === 'removeFiles' ? `removeFiles ${o.paths.join()}` : `${o.op} ${o.table}`));

test('ids are UUIDs, and mixing two always gives the same one', () => {
  const id = makeId();
  assert.match(id, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.notEqual(makeId(), id);
  assert.equal(mixIds(id, UID), mixIds(id, UID));
  assert.notEqual(mixIds(id, UID), mixIds(id, BO));
  assert.equal(mixIds(id, UID).length, 36);
});

test('posts survive the trip to the database and back', () => {
  const musics: Music[] = [
    { kind: 'none' },
    { kind: 'loop', id: 'slab-flow' },
    { kind: 'tag', title: 'Just a name' },
    { kind: 'song', songId: '1', title: 'T', artist: 'A', artworkUrl: 'a', previewUrl: 'p', storeUrl: 's', startTimeSec: 45, durationSec: 15 },
  ];
  const videos: (VideoRef | undefined)[] = [
    undefined,
    { kind: 'demo', id: 'cave' },
    { kind: 'cloud', path: `${UID}/a.mp4`, poster: `${UID}/a.jpg`, trim: { startSec: 1.5, endSec: 20 }, coverSec: 0 },
    { kind: 'cloud', path: `${UID}/b.mp4` },
  ];
  for (const music of musics) {
    for (const video of videos) {
      const before = post({ music, ...(video && { video }), audience: 'me', problemId: 'p1' });
      const row = postRow(before, UID, state);
      assert.deepEqual(postFrom({ ...row, likes: [], comments: [] }, UID, gymBook(state.gyms)), before);
    }
  }
  assert.equal(postRow(post({ attempts: 1 }), UID, state).outcome, 'flash');
  assert.equal(postRow(post({ sent: false }), UID, state).outcome, 'attempt');
  assert.equal(postRow(post(), UID, state).audience, 'everyone');
});

test('drafts survive it too', () => {
  const draft: SavedDraft = {
    id: makeId(), savedAt: 1_700_000_000_000, grade: -1, sent: false, attempts: 3, styles: [], music: { kind: 'none' }, songLengthSec: undefined,
    caption: '', gymId: '', taggedIds: [], audience: 'friends', logged: true,
  };
  const { songLengthSec: _, ...expected } = draft;
  assert.deepEqual(draftFrom(draftRow(draft, UID, state), gymBook([])), expected);
});

test('likes and comments from the server name you as "me"', () => {
  const row = {
    ...postRow(post(), BO, state),
    likes: [{ user_id: UID }, { user_id: BO }],
    comments: [
      { id: 'late', user_id: BO, text: 'b', created_at: '2026-01-02T00:00:00Z' },
      { id: 'early', user_id: UID, text: 'a', created_at: '2026-01-01T00:00:00Z' },
      { id: 'reported', user_id: BO, text: 'x', created_at: '2026-01-01T00:00:00Z' },
    ],
  };
  const got = postFrom(row, UID, gymBook([]), new Set(['reported']));
  assert.equal(got.authorId, BO);
  assert.deepEqual(got.bumps, ['me', BO]);
  assert.deepEqual(got.comments.map((c) => [c.id, c.authorId]), [['early', 'me'], ['late', BO]]);
});

test('the same gym name always gets the same id', () => {
  const book = gymBook([WALL]);
  assert.equal(book.idOf('the wall'), WALL.id);
  assert.equal(book.idOf('Other'), 'typed-other');
  assert.equal(book.idOf('OTHER'), 'typed-other');
  assert.equal(book.idOf(null), '');
  assert.equal(book.gyms.length, 2);
});

test('posting, deleting and restoring a climb', () => {
  const p = post();
  const posted = reducer(state, { type: 'postClimb', post: p, problemId: 'pr', sessionId: makeId() });
  assert.deepEqual(brief(opsFor(state, posted, UID, referencedFiles)), ['upsert climbs', 'upsert sessions']);

  const [gone, ...none] = ops(posted, { type: 'deletePost', postId: p.id, at: 5000 });
  assert.deepEqual(none, []);
  assert.ok(gone.op === 'upsert' && gone.row.deleted_at === '1970-01-01T00:00:05.000Z');
  const trashed = reducer(posted, { type: 'deletePost', postId: p.id, at: 5000 });
  const [back] = ops(trashed, { type: 'restorePost', postId: p.id });
  assert.ok(back.op === 'upsert' && back.row.deleted_at === null);
  assert.deepEqual(ops(trashed, { type: 'deleteForever', postId: p.id }), [{ op: 'delete', table: 'climbs', match: { id: p.id } }]);
});

test('files go only when nothing of yours uses them', () => {
  const video: VideoRef = { kind: 'cloud', path: `${UID}/a.mp4`, poster: `${UID}/a.jpg` };
  const draft = { ...post({ video }), savedAt: 1, logged: false } as unknown as SavedDraft;
  const withDraft = { ...state, drafts: [draft] };
  const p = post({ video });
  // posting a draft: the post now holds the clip
  assert.deepEqual(brief(ops(withDraft, { type: 'addPost', post: p, draftId: draft.id })), ['upsert climbs', 'delete climbs']);
  assert.deepEqual(brief(ops(withDraft, { type: 'deleteDraft', draftId: draft.id })), ['delete climbs', `removeFiles ${UID}/a.mp4,${UID}/a.jpg`]);
  // other people's files are never yours to remove
  const theirs = { ...state, posts: [post({ authorId: BO, video: { kind: 'cloud', path: `${BO}/b.mp4` } })], friendIds: [BO] };
  assert.ok(!brief(ops(theirs, { type: 'load', state })).some((o) => o.startsWith('removeFiles')));
});

test('likes, comments, reports, follows, blocks and songs', () => {
  const p = post({ authorId: BO, comments: [{ id: makeId(), authorId: BO, text: 'x', at: 1 }] });
  const s = { ...state, posts: [p] };
  const mine = { id: makeId(), authorId: 'me', text: 'nice', at: 2 };
  assert.deepEqual(brief(ops(s, { type: 'toggleBump', postId: p.id })), ['upsert likes']);
  assert.deepEqual(brief(ops(s, { type: 'toggleBump', postId: p.id }, { type: 'toggleBump', postId: p.id })), []);
  assert.deepEqual(brief(ops(s, { type: 'addComment', postId: p.id, comment: mine })), ['upsert comments']);
  const commented = reducer(s, { type: 'addComment', postId: p.id, comment: mine });
  assert.deepEqual(brief(ops(commented, { type: 'deleteComment', postId: p.id, commentId: mine.id })), ['delete comments']);
  assert.deepEqual(brief(ops(s, { type: 'deleteComment', postId: p.id, commentId: p.comments[0].id })), ['upsert reports']);
  assert.deepEqual(ops(s, { type: 'report', postId: p.id }), ops(s, { type: 'report', postId: p.id }), 'reporting twice is one report');
  assert.deepEqual(brief(ops({ ...s, friendIds: [BO] }, { type: 'block', climberId: BO })), ['upsert blocks', 'delete follows']);
  assert.deepEqual(brief(ops(s, { type: 'toggleSavedSong', song })), ['upsert saved_songs']);
  // liking your own post isn't an edit of it
  assert.deepEqual(brief(ops({ ...state, posts: [post({ id: p.id })] }, { type: 'toggleBump', postId: p.id })), ['upsert likes']);
});

test('groups: making, joining and leaving', () => {
  const group = { id: makeId(), name: 'G', gymId: WALL.id, code: 'ABC234', memberIds: [BO], mine: true };
  assert.deepEqual(brief(ops(state, { type: 'joinGroup', group })), ['upsert groups', 'upsert group_members', 'upsert group_members']);
  assert.deepEqual(brief(ops({ ...state, groups: [group] }, { type: 'leaveGroup', groupId: group.id })), ['delete groups']);
  const theirs = { ...group, mine: false };
  assert.deepEqual(brief(ops(state, { type: 'joinGroup', group: theirs })), ['upsert group_members']);
  assert.deepEqual(brief(ops({ ...state, groups: [theirs] }, { type: 'leaveGroup', groupId: group.id })), ['delete group_members']);
});

const fetched = (extra: Partial<Fetched> = {}): Fetched => ({
  profile: { id: UID, username: 'ana', full_name: 'Ana', bio: '', avatar_url: null, home_gym: 'The Wall', email: 'a@b.co', phone: null },
  climbs: [], sessions: [], songs: [], following: [], blocked: [], reports: [], groups: [], publicGroups: [], people: [], week: [], ...extra,
});
const load = (data: Fetched) => cloudData(data, UID, state.gyms, (path) => `https://x/${path}`);

test('the server’s data becomes the app’s, and sending it straight back changes nothing', () => {
  const bare = { likes: [], comments: [] };
  const [live, deleted] = [post(), post()];
  const draft = { ...post(), savedAt: 1000, logged: false } as unknown as SavedDraft;
  const data = fetched({
    climbs: [
      { ...postRow(live, UID, state), ...bare },
      { ...postRow(deleted, UID, state, 9000), ...bare },
      { ...draftRow(draft, UID, state), ...bare },
      { ...postRow(post(), BO, state), likes: [{ user_id: UID }], comments: [] },
    ],
    sessions: [{ id: 's', user_id: UID, gym_name: 'New Gym', started_at: '2026-01-01T00:00:00Z', ended_at: null, problems: [] }],
    following: [BO],
    people: [{ id: BO, username: 'bo', full_name: 'Bo', bio: '', avatar_url: `${BO}/1.jpg`, home_gym: null }],
    week: [
      { user_id: BO, v_grade: 5, outcome: 'attempt', created_at: '2026-01-01T10:00:00Z' },
      { user_id: BO, v_grade: 3, outcome: 'send', created_at: '2026-01-01T11:00:00Z' },
    ],
  });
  const next = reducer(state, { type: 'sync', data: load(data) });
  assert.deepEqual([next.posts.length, next.trash.length, next.drafts.length], [2, 1, 1]);
  assert.equal(next.activeSessionId, 's');
  assert.equal(next.profile?.gymId, WALL.id);
  assert.ok(next.gyms.some((g) => g.name === 'New Gym'));
  assert.deepEqual(next.people[0], { id: BO, name: 'Bo', username: 'bo', gymId: '', weekClimbs: 2, weekSessions: 1, hardest: 3, photo: `https://x/${BO}/1.jpg` });
  const again = reducer(next, { type: 'sync', data: cloudData(data, UID, next.gyms, (path) => `https://x/${path}`) });
  assert.deepEqual(opsFor(next, again, UID, referencedFiles), []);
  assert.deepEqual(peopleIn(data, UID), [BO]);
});

test('a clip still waiting to upload survives a sync, then becomes the uploaded one everywhere', () => {
  const video: VideoRef = { kind: 'saved', name: 'clip', trim: { startSec: 0, endSec: 15 } };
  const p = post({ video });
  const posted = reducer(state, { type: 'postClimb', post: p, problemId: 'pr', sessionId: makeId() });
  const server = { ...postRow(p, UID, posted), likes: [], comments: [] };
  assert.equal(server.video_url, null);
  const synced = reducer(posted, { type: 'sync', data: load(fetched({ climbs: [server] })) });
  assert.deepEqual(synced.posts[0].video, video);
  assert.deepEqual(clipsToUpload(synced), [video]);

  const path = `${UID}/clip.mp4`;
  const done = reducer(posted, { type: 'clipUploaded', name: 'clip', path });
  assert.deepEqual(done.posts[0].video, { kind: 'cloud', path, trim: { startSec: 0, endSec: 15 } });
  assert.equal(referencedVideos(done).size, 0, 'the log uses the uploaded copy too');
  assert.deepEqual(clipsToUpload(done), []);
  assert.deepEqual(brief(opsFor(posted, done, UID, referencedFiles)), ['upsert climbs', 'upsert sessions']);
});

test('clips that are only in the log are not uploaded', () => {
  const s = [
    { type: 'startSession', id: 's', gymId: WALL.id, at: 1 },
    { type: 'addProblem', id: 'p', grade: 1 },
    { type: 'addAttempt', problemId: 'p', attempt: { id: 'a', at: 1, sent: false, video: { kind: 'saved', name: 'x' } } },
  ].reduce((st, a) => reducer(st, a as Action), state);
  assert.deepEqual(clipsToUpload(s), []);
});

test('bringing over what was on this phone', () => {
  const local: AppState = {
    ...emptyState,
    profile: { name: 'K', username: 'k', bio: '', gymId: 'harbor' },
    posts: [post({ gymId: 'harbor', bumps: ['maya'] }), post({ authorId: 'maya' })],
    sessions: [{ id: 'old', gymId: 'typed-garage', startedAt: 1, problems: [] }],
    activeSessionId: 'old',
    savedSongs: [song],
    gyms: [{ id: 'typed-garage', name: 'Garage' }],
  };
  assert.ok(hasOwnData(local));
  const after = bringOver(state, { ...local, gyms: [...local.gyms, { id: 'harbor', name: 'Harbor Boulders' }] }, makeId, 99);
  assert.equal(after.posts.length, 1);
  assert.equal(after.posts[0].audience, 'me', 'nothing becomes public by itself');
  assert.deepEqual([after.posts[0].bumps, after.posts[0].taggedIds], [[], []]);
  assert.equal(after.sessions[0].endedAt, 99);
  assert.deepEqual(brief(opsFor(state, after, UID, referencedFiles)), ['upsert climbs', 'upsert sessions', 'upsert saved_songs']);
  const row = postRow(after.posts[0], UID, after);
  assert.equal(row.gym_name, 'Harbor Boulders');
  assert.ok(!hasOwnData(leftBehind(local)));
  assert.equal(leftBehind(local).posts.length, 1);
});

test('your weekly count with an account is what you shared', () => {
  const now = new Date(2026, 0, 7).getTime(); // a Wednesday
  const posts = [post({ createdAt: now - 1000 }), post({ createdAt: now - 1000, audience: 'me' }), post({ createdAt: now - 7 * 864e5 }), post({ createdAt: now, authorId: BO })];
  assert.equal(weeklyShared(posts, now), 1);
});
