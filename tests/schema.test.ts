// Runs the real supabase/schema.sql in a small Postgres inside Node, then tries to get at
// other people's data. Supabase's own parts (auth, storage) are stand-ins.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';

import { PGlite } from '@electric-sql/pglite';

import { opsFor, type CloudOp } from '../src/lib/cloudMap.ts';
import { emptyState, makeId, reducer, referencedFiles, type Action } from '../src/lib/logic.ts';
import type { AppState, Post } from '../src/types.ts';

const SCHEMA = readFileSync(new URL('../supabase/schema.sql', import.meta.url), 'utf8');
const [ANA, BO, CY] = ['a', 'b', 'c'].map((x) => `${x.repeat(8)}-0000-4000-8000-000000000000`);
const db = new PGlite();

/** Run something as a signed-in climber, exactly as the app's key would. */
async function as<T = Record<string, unknown>>(uid: string | null, sql: string, params: unknown[] = []): Promise<T[]> {
  return db.transaction(async (tx) => {
    await tx.query(`select set_config('test.uid', $1, true)`, [uid ?? '']);
    await tx.exec(`set local role ${uid ? 'authenticated' : 'anon'}`);
    return (await tx.query<T>(sql, params)).rows;
  });
}
after(() => db.close());
const denied = (work: Promise<unknown>) => assert.rejects(work, /permission denied|row-level security/);
const count = async (uid: string, sql: string) => (await as(uid, sql)).length;

async function climb(uid: string, extra: Record<string, unknown> = {}): Promise<string> {
  const id = crypto.randomUUID();
  const row = { id, v_grade: 4, outcome: 'send', attempts: 2, ...extra };
  const keys = Object.keys(row);
  await as(uid, `insert into climbs (${keys.join()}) values (${keys.map((_, i) => `$${i + 1}`).join()})`, Object.values(row));
  return id;
}

before(async () => {
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create schema auth; create schema storage;
    create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}');
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
    grant usage on schema auth, storage, public to anon, authenticated;
    create table storage.buckets (id text primary key, name text, public boolean);
    create table storage.objects (bucket_id text, name text);
    create function storage.foldername(name text) returns text[] language sql immutable as
      $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
    grant all on storage.objects to authenticated;
    alter table storage.objects enable row level security;
    create publication supabase_realtime;
  `);
  await db.exec(SCHEMA);
  await db.exec(SCHEMA); // running it twice has to work
  for (const [id, name] of [[ANA, 'ana'], [BO, 'bo.b'], [CY, 'cy_c']]) {
    await db.query('insert into auth.users values ($1, $2, $3)', [id, `${name}@example.com`, { username: name, full_name: name, home_gym: 'Wall' }]);
  }
});

test('signing up makes a profile, and a taken username stops it', async () => {
  const [me] = await as(ANA, 'select * from my_profile()');
  assert.equal(me.username, 'ana');
  assert.equal(me.email, 'ana@example.com');
  assert.deepEqual(await as(null, `select username_available('ANA') as a, username_available('zed') as z`), [{ a: false, z: true }]);
  await assert.rejects(db.query('insert into auth.users values ($1, $2, $3)', [crypto.randomUUID(), 'x@example.com', { username: 'Ana', full_name: 'x' }]), /duplicate key/);
  await assert.rejects(as(BO, `update profiles set username = 'ana' where id = auth.uid()`), /duplicate key/);
});

test('email and phone are readable by nobody else', async () => {
  assert.equal(await count(BO, 'select id, username from profiles'), 3);
  await denied(as(BO, 'select email from profiles'));
  await denied(as(BO, 'select phone from profiles'));
  await denied(as(BO, 'select * from profiles'));
  await denied(as(BO, `select id from profiles where email like 'ana%'`)); // no guessing through filters either
  assert.deepEqual((await as(BO, 'select id from my_profile()')).map((r) => r.id), [BO]);
});

test('signed-out visitors can read nothing', async () => {
  for (const table of ['profiles', 'climbs', 'follows', 'groups', 'group_members', 'likes', 'comments', 'saved_songs', 'sessions', 'blocks', 'reports']) {
    await denied(as(null, `select 1 from ${table}`));
    const { rows } = await db.query<{ on: boolean }>(`select relrowsecurity as on from pg_class where oid = 'public.${table}'::regclass`);
    assert.ok(rows[0].on, `${table} needs row level security`);
  }
  await denied(as(null, 'select * from my_profile()'));
});

test('only shared climbs are visible to others', async () => {
  const shared = await climb(ANA);
  const hidden = [
    await climb(ANA, { audience: 'me' }),
    await climb(ANA, { is_draft: true }),
    await climb(ANA, { deleted_at: new Date().toISOString() }),
  ];
  const ids = (rows: Record<string, unknown>[]) => rows.map((r) => r.id);
  const seen = ids(await as(BO, 'select id from climbs'));
  assert.ok(seen.includes(shared));
  assert.ok(hidden.every((id) => !seen.includes(id)));
  assert.equal(await count(ANA, 'select 1 from climbs'), 4);
  // and what can't be seen can't be liked or commented on
  await denied(as(BO, 'insert into likes (climb_id) values ($1)', [hidden[0]]));
  await denied(as(BO, `insert into comments (climb_id, text) values ($1, 'hi')`, [hidden[1]]));
});

test('nobody can write as someone else', async () => {
  const id = await climb(ANA);
  await denied(climb(BO, { user_id: ANA }));
  await denied(as(BO, 'insert into likes (climb_id, user_id) values ($1, $2)', [id, ANA]));
  await denied(as(BO, `insert into comments (climb_id, user_id, text) values ($1, $2, 'x')`, [id, ANA]));
  await denied(as(BO, 'insert into follows (follower_id, following_id) values ($1, $2)', [ANA, CY]));
  await denied(as(BO, 'insert into sessions (user_id) values ($1)', [ANA]));
  assert.equal(await count(BO, `update climbs set caption = 'mine' where id = '${id}' returning id`), 0);
  assert.equal(await count(BO, `delete from climbs where id = '${id}' returning id`), 0);
  assert.equal(await count(BO, `update profiles set bio = 'x' where id = '${ANA}' returning id`), 0);
  // the app saves with "insert or update": that mustn't take over another person's row
  await denied(as(BO, `insert into climbs (id, v_grade, outcome) values ($1, 1, 'send') on conflict (id) do update set caption = 'stolen'`, [id]));
});

test('the log, saved songs and reports are private', async () => {
  await as(ANA, `insert into sessions (gym_name) values ('Wall')`);
  await as(ANA, `insert into saved_songs (song_id, title, preview_url) values ('1', 't', 'https://a.apple.com/x')`);
  await as(ANA, 'insert into reports (reported_user_id) values ($1)', [BO]);
  for (const table of ['sessions', 'saved_songs', 'reports']) {
    assert.equal(await count(ANA, `select 1 from ${table}`), 1);
    assert.equal(await count(BO, `select 1 from ${table}`), 0, table);
  }
});

test('clips open only for people who can see the post', async () => {
  const file = (n: string) => `${ANA}/${n}.mp4`;
  for (const n of ['open', 'private', 'loose']) await as(ANA, `insert into storage.objects values ('climb-videos', $1)`, [file(n)]);
  await climb(ANA, { video_url: file('open') });
  await climb(ANA, { video_url: file('private'), audience: 'me' });
  const names = async (uid: string) => (await as<{ name: string }>(uid, 'select name from storage.objects order by name')).map((r) => r.name);
  assert.deepEqual(await names(BO), [file('open')]);
  assert.equal((await names(ANA)).length, 3);
  // pointing a post of your own at someone's private file mustn't unlock it
  await assert.rejects(climb(BO, { video_url: file('private') }), /violates check constraint/);
  await denied(as(BO, `insert into storage.objects values ('climb-videos', $1)`, [file('planted')]));
  assert.equal(await count(BO, 'delete from storage.objects returning name'), 0);
});

test('posts can only load music files from Apple', async () => {
  const song = { music_kind: 'song', song_id: '1', song_title: 't' };
  await climb(ANA, { ...song, song_preview_url: 'https://audio-ssl.itunes.apple.com/a.m4a', song_artwork_url: 'https://is1-ssl.mzstatic.com/a.jpg' });
  for (const url of ['https://evil.example/a.m4a', 'https://evil.example/x.apple.com/a', 'https://notapple.com/a', 'http://a.apple.com/a']) {
    await assert.rejects(climb(ANA, { ...song, song_preview_url: url }), /violates check constraint/, url);
  }
  await assert.rejects(climb(ANA, { music_kind: 'loop' }), /violates check constraint/);
});

test('blocking works in both directions', async () => {
  const [anas, cys] = [await climb(ANA), await climb(CY)];
  await as(CY, `insert into comments (climb_id, text) values ($1, 'nice')`, [anas]);
  await as(ANA, 'insert into blocks (blocked_id) values ($1)', [CY]);
  assert.equal(await count(ANA, `select 1 from climbs where id = '${cys}'`), 0);
  assert.equal(await count(CY, `select 1 from climbs where id = '${anas}'`), 0);
  assert.equal(await count(ANA, 'select 1 from comments'), 0);
  await denied(as(CY, 'insert into likes (climb_id) values ($1)', [anas]));
  await denied(as(CY, 'insert into follows (following_id) values ($1)', [ANA]));
  assert.equal(await count(CY, 'select 1 from blocks'), 0, "you aren't told who blocked you");
  assert.equal(await count(BO, `select 1 from climbs where id in ('${anas}', '${cys}')`), 2);
});

test('private groups need the code, public ones do not', async () => {
  const make = async (code: string, isPublic: boolean) => {
    const id = crypto.randomUUID();
    await as(ANA, 'insert into groups (id, name, invite_code, is_public) values ($1, $2, $2, $3)', [id, code, isPublic]);
    await as(ANA, 'insert into group_members (group_id) values ($1)', [id]);
    return id;
  };
  const [secret, open] = [await make('SECRET', false), await make('PUBLIC', true)];
  assert.deepEqual((await as(BO, 'select id from groups')).map((g) => g.id), [open]);
  assert.equal(await count(BO, `select 1 from group_members where group_id = '${secret}'`), 0);
  await denied(as(BO, 'insert into group_members (group_id) values ($1)', [secret]));
  await as(BO, 'insert into group_members (group_id) values ($1)', [open]);
  // strangers can't be added to a group, people you follow can
  await denied(as(ANA, 'insert into group_members (group_id, user_id) values ($1, $2)', [secret, BO]));
  assert.deepEqual(await as(BO, `select join_group('NOPE22') as id`), [{ id: null }]);
  assert.deepEqual(await as(BO, `select join_group('secret') as id`), [{ id: secret }]);
  assert.equal(await count(BO, `select 1 from group_members where group_id = '${secret}'`), 2);
  // the app repeats the join when it syncs; that has to be harmless
  await as(BO, 'insert into group_members (group_id) values ($1) on conflict (group_id, user_id) do nothing', [secret]);
  assert.equal(await count(BO, `delete from groups where id = '${secret}' returning id`), 0);
  await as(BO, 'delete from group_members where user_id = auth.uid()');
  assert.deepEqual((await as(BO, 'select id from groups')).map((g) => g.id), [open]);
});

/** Do what supabase-js would do with one of the app's writes. */
async function perform(uid: string, op: CloudOp) {
  if (op.op === 'removeFiles') return;
  const value = (v: unknown) => (v !== null && typeof v === 'object' && !Array.isArray(v) ? JSON.stringify(v) : v);
  const where = (match: Record<string, unknown>, from = 1) => Object.keys(match).map((k, i) => `${k} = $${from + i}`).join(' and ');
  if (op.op === 'delete') return as(uid, `delete from ${op.table} where ${where(op.match)}`, Object.values(op.match));
  const keys = Object.keys(op.row);
  const values = Object.entries(op.row).map(([k, v]) => (k === 'problems' ? JSON.stringify(v) : value(v)));
  if (op.op === 'update') {
    const set = keys.map((k, i) => `${k} = $${i + 1}`).join();
    return as(uid, `update ${op.table} set ${set} where ${where(op.match, keys.length + 1)}`, [...values, ...Object.values(op.match)]);
  }
  const clash = op.keep ? 'nothing' : `update set ${keys.map((k) => `${k} = excluded.${k}`).join()}`;
  await as(uid, `insert into ${op.table} (${keys.join()}) values (${keys.map((_, i) => `$${i + 1}`).join()}) on conflict (${op.on}) do ${clash}`, values);
}

test('the database accepts everything the app sends, even twice', async () => {
  const base = { gymId: 'g', grade: 5, color: 'Red', attempts: 3, sent: true, styles: ['Dyno' as const], taggedIds: [ANA], caption: 'x', bumps: [], comments: [] };
  const make = (extra: Partial<Post>): Post => ({ ...base, id: makeId(), authorId: 'me', createdAt: Date.now(), music: { kind: 'none' }, ...extra });
  const song = { songId: '9', title: 'T', artist: 'A', artworkUrl: 'https://is1-ssl.mzstatic.com/a.jpg', previewUrl: 'https://audio-ssl.itunes.apple.com/a.m4a', storeUrl: 'https://music.apple.com/x' };
  const [mine, theirs] = [
    make({ video: { kind: 'cloud', path: `${BO}/v.mp4`, poster: `${BO}/v.jpg`, trim: { startSec: 1.5, endSec: 20 }, coverSec: 2 }, music: { kind: 'song', ...song, startTimeSec: 4, durationSec: 15 } }),
    await climb(ANA),
  ];
  const comment = { id: makeId(), authorId: ANA, text: 'rude', at: 1 };
  await as(ANA, `insert into comments (id, climb_id, text) values ($1, $2, 'rude')`, [comment.id, theirs]);
  const group = { id: makeId(), name: 'G', gymId: 'g', code: 'QQQ222', memberIds: [ANA], mine: true };
  const reply = { id: makeId(), authorId: 'me', text: 'nice', at: Date.now() };
  const demo = make({ video: { kind: 'demo', id: 'slab' }, music: { kind: 'loop', id: 'warm-up' } });

  let state: AppState = {
    ...emptyState,
    profile: { name: 'Bo', username: 'bo.b', bio: '', gymId: 'g' },
    gyms: [{ id: 'g', name: 'Gym' }],
    posts: [make({ id: theirs, authorId: ANA, comments: [comment] })],
  };
  const actions: Action[] = [
    { type: 'setProfile', profile: { name: 'Bo B', username: 'bo.b', bio: 'hi', gymId: 'g', email: 'new@example.com', phone: '+1 555 010 0222' } },
    { type: 'postClimb', post: mine, problemId: makeId(), sessionId: makeId() },
    { type: 'postClimb', post: demo, problemId: makeId(), sessionId: makeId() },
    { type: 'saveDraft', draft: { ...make({ music: { kind: 'tag', title: 'name' } }), savedAt: Date.now(), styles: [], logged: true } },
    { type: 'toggleBump', postId: theirs },
    { type: 'addComment', postId: theirs, comment: reply },
    { type: 'addFriend', climberId: ANA },
    { type: 'joinGroup', group },
    { type: 'toggleSavedSong', song: { ...song, lengthSec: 200 } },
    { type: 'deleteComment', postId: theirs, commentId: comment.id },
    { type: 'report', postId: theirs },
    { type: 'deletePost', postId: demo.id, at: Date.now() },
    { type: 'deleteForever', postId: demo.id },
    { type: 'toggleBump', postId: theirs },
    { type: 'deleteComment', postId: theirs, commentId: reply.id },
    { type: 'leaveGroup', groupId: group.id },
    { type: 'removeFriend', climberId: ANA },
  ];
  for (const action of actions) {
    const next = reducer(state, action);
    const ops = opsFor(state, next, BO, referencedFiles);
    assert.ok(ops.length > 0, action.type);
    for (const op of ops) {
      await perform(BO, op);
      await perform(BO, op);
    }
    state = next;
  }
  assert.equal((await as(BO, 'select phone from my_profile()'))[0].phone, '+1 555 010 0222');
  assert.equal(await count(BO, 'select 1 from reports'), 2);
  assert.equal(await count(BO, 'select 1 from climbs where user_id = auth.uid()'), 2);
  const [log] = await as<{ problems: unknown[] }>(BO, 'select problems from sessions');
  assert.equal(log.problems.length, 2);
});

test('deleting your account takes your rows with it, and nobody else’s', async () => {
  const before = await count(ANA, 'select 1 from climbs where user_id = auth.uid()');
  await climb(CY);
  await as(CY, 'select delete_my_account()');
  const { rows } = await db.query<{ n: number }>('select count(*)::int as n from climbs where user_id = $1', [CY]);
  assert.equal(rows[0].n, 0);
  assert.equal(await count(ANA, 'select 1 from climbs where user_id = auth.uid()'), before);
});
