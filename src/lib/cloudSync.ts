// Keeps one account's data in step with Supabase. The only file that reads and writes tables.
//
// Changes show on screen first and wait in a queue saved on this device, so nothing is lost
// offline. What the server has is only applied while that queue is empty; otherwise it would
// undo changes that are still on their way.
import type { AppState, Climber, Gym, Message, Profile } from '../types';
import { avatarLink, removeEverything, removeFiles, removeOldAvatars, uploadAvatar } from './cloudClips';
import {
  climberFrom,
  cloudData,
  gymBook,
  messageFrom,
  peopleIn,
  profileColumns,
  type AcceptRow,
  type CloudOp,
  type FeedRow,
  type Fetched,
  type GroupRow,
  type MessageRow,
  type ProfileRow,
  type ReadRow,
  type SessionRow,
  type SongRow,
  type WeekRow,
} from './cloudMap';
import { makeId, weekStart, type CloudData } from './logic';
import { client, notSetUp, passing } from './supabase';

const FEED_SIZE = 50;
const MESSAGES = 1000; // the newest ones; older ones stay on the server
const PAGE = 1000; // the most rows Supabase gives at once
const RETRY_MS = 20_000;
const PEOPLE = 'id, username, full_name, bio, avatar_url, home_gym'; // email and phone can't be asked for

export type SyncStatus = 'loading' | 'ready' | 'offline' | 'setup' | 'noProfile';

class Trouble extends Error {
  readonly status: SyncStatus;
  constructor(status: SyncStatus) {
    super(status);
    this.status = status;
  }
}

type Answer = { data: unknown; error: { code?: string; message: string } | null; status: number };

/** The rows from an answer, or a reason there are none. */
function rows<T>({ data, error }: Answer): T {
  if (error) throw new Trouble(notSetUp(error) ? 'setup' : 'offline');
  return data as T;
}

async function everyPage<T>(page: (from: number, to: number) => PromiseLike<Answer>): Promise<T[]> {
  const all: T[] = [];
  for (;;) {
    const next = rows<T[]>(await page(all.length, all.length + PAGE - 1));
    all.push(...next);
    if (next.length < PAGE) return all;
  }
}

const chunks = <T>(list: T[], size: number) => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));

async function fetchAccount(uid: string): Promise<Fetched> {
  const db = client();
  const [profile] = rows<ProfileRow[]>(await db.rpc('my_profile'));
  if (!profile) throw new Trouble('noProfile');

  const climb = '*, likes(user_id), comments(id, user_id, text, created_at)';
  const group = '*, group_members(user_id)';
  const [mine, feed, sessions, songs, follows, blocks, reports, memberships, open, gym, messages, accepts, reads, followers] = await Promise.all([
    everyPage<FeedRow>((a, b) => db.from('climbs').select(climb).eq('user_id', uid).order('created_at', { ascending: false }).order('id').range(a, b)),
    db.from('climbs').select(climb).neq('user_id', uid).order('created_at', { ascending: false }).limit(FEED_SIZE).then((x) => rows<FeedRow[]>(x)),
    everyPage<SessionRow>((a, b) => db.from('sessions').select('*').eq('user_id', uid).order('started_at', { ascending: false }).order('id').range(a, b)),
    db.from('saved_songs').select('*').eq('user_id', uid).order('created_at', { ascending: false }).then((x) => rows<SongRow[]>(x)),
    db.from('follows').select('following_id').eq('follower_id', uid).then((x) => rows<{ following_id: string }[]>(x)),
    db.from('blocks').select('blocked_id').eq('blocker_id', uid).then((x) => rows<{ blocked_id: string }[]>(x)),
    db.from('reports').select('climb_id, comment_id, message_id').eq('reporter_id', uid).then((x) => rows<Fetched['reports']>(x)),
    db.from('group_members').select('group_id').eq('user_id', uid).then((x) => rows<{ group_id: string }[]>(x)),
    db.from('groups').select(group).eq('is_public', true).order('created_at', { ascending: false }).limit(FEED_SIZE).then((x) => rows<GroupRow[]>(x)),
    db.rpc('gym_feed').select(climb).then((x) => rows<FeedRow[]>(x)),
    db.from('messages').select('*').or(`sender_id.eq.${uid},recipient_id.eq.${uid}`).order('created_at', { ascending: false }).limit(MESSAGES).then((x) => rows<MessageRow[]>(x)),
    db.from('chat_accepts').select('user_id, other_id').then((x) => rows<AcceptRow[]>(x)),
    db.from('chat_reads').select('other_id, read_at, cleared_at').then((x) => rows<ReadRow[]>(x)),
    db.from('follows').select('follower_id').eq('following_id', uid).then((x) => rows<{ follower_id: string }[]>(x)),
  ]);
  const loaded = new Set([...mine, ...feed, ...gym].map((c) => c.id));
  const sent = [...new Set(messages.flatMap((m) => (m.climb_id && !loaded.has(m.climb_id) ? [m.climb_id] : [])))];
  const sentClimbs = await Promise.all(chunks(sent, 100).map(async (ids) => rows<FeedRow[]>(await db.from('climbs').select(climb).in('id', ids))));
  const groups =
    memberships.length === 0
      ? []
      : rows<GroupRow[]>(await db.from('groups').select(group).in('id', memberships.map((m) => m.group_id)).order('created_at', { ascending: false }));

  const found = {
    profile,
    climbs: [...mine, ...feed],
    extra: [...gym, ...sentClimbs.flat()],
    messages,
    accepts,
    reads,
    followers: followers.map((f) => f.follower_id),
    sessions,
    songs,
    following: follows.map((f) => f.following_id),
    blocked: blocks.map((b) => b.blocked_id),
    reports,
    groups,
    publicGroups: open,
  };
  const locals = profile.home_gym
    ? rows<ProfileRow[]>(await db.from('profiles').select(PEOPLE).eq('home_gym', profile.home_gym).neq('id', uid).limit(FEED_SIZE))
    : [];
  const known = new Set(locals.map((p) => p.id));
  const others = peopleIn(found, uid).filter((id) => !known.has(id));
  const more = await Promise.all(chunks(others, 100).map(async (ids) => rows<ProfileRow[]>(await db.from('profiles').select(PEOPLE).in('id', ids))));
  const people = [...locals, ...more.flat()];

  const monday = new Date(weekStart(Date.now())).toISOString();
  const week = await Promise.all(
    chunks(people.map((p) => p.id), 100).map(async (ids) =>
      rows<WeekRow[]>(
        await db.from('climbs').select('user_id, v_grade, outcome, created_at').in('user_id', ids).gte('created_at', monday),
      ),
    ),
  );
  return { ...found, people, week: week.flat() };
}

// ------------------------------------------------------------------ the queue

type Waiting = CloudOp & { n: string };
const queueKey = (uid: string) => `topout-queue:${uid}`;

async function send(op: CloudOp): Promise<Answer> {
  const db = client();
  switch (op.op) {
    case 'upsert':
      return db.from(op.table).upsert(op.row, { onConflict: op.on, ignoreDuplicates: op.keep ?? false });
    case 'update':
      return db.from(op.table).update(op.row).match(op.match);
    case 'delete':
      return db.from(op.table).delete().match(op.match);
    case 'removeFiles':
      await removeFiles(op.paths).catch(() => {}); // at worst a file nobody can reach is left over
      return { data: null, error: null, status: 200 };
  }
}

type Hooks = {
  getState: () => AppState;
  onData: (data: CloudData) => void;
  onStatus: (status: SyncStatus) => void;
  onMessage: (message: Message) => void;
  /** the server said no to a change; its own version comes back right after */
  onRefused: () => void;
};

export type Sync = ReturnType<typeof createSync>;

export function createSync(uid: string, { getState, onData, onStatus, onMessage, onRefused }: Hooks) {
  const key = queueKey(uid);
  let memory: Waiting[] = [];
  let changed = 0; // goes up with every change of ours
  let sending: Promise<boolean> | null = null;
  let loading: Promise<void> | null = null;
  let again = false;
  let running = false;
  let lastLoad = 0;
  let nudge: ReturnType<typeof setTimeout> | undefined;

  // read fresh each time, because another tab may have added to it
  const queue = (): Waiting[] => {
    try {
      return JSON.parse(localStorage.getItem(key) ?? '[]') as Waiting[];
    } catch {
      return memory;
    }
  };
  const keep = (next: Waiting[]) => {
    memory = next;
    try {
      if (next.length > 0) localStorage.setItem(key, JSON.stringify(next));
      else localStorage.removeItem(key);
    } catch {
      // storage full or blocked: the queue lasts for this visit
    }
  };

  /** Send what's waiting, oldest first. False if some had to stay. */
  const flush = (): Promise<boolean> => {
    sending ??= (async () => {
      let refused = false;
      for (let op = queue()[0]; op; op = queue()[0]) {
        const { error, status } = await send(op).catch((): Answer => ({ data: null, error: { message: 'No answer' }, status: 0 }));
        if (error && passing({ code: error.code, status })) return false;
        if (error) refused = true;
        const { n } = op;
        keep(queue().filter((x) => x.n !== n));
      }
      if (refused && running) {
        onRefused();
        soon();
      }
      return true;
    })().finally(() => {
      sending = null;
    });
    return sending;
  };

  /** Get the server's version of everything. */
  const refresh = (): Promise<void> => {
    if (loading) {
      again = true; // whatever prompted this may have come too late for the one under way
      return loading.then(() => loading ?? undefined);
    }
    loading = (async () => {
      do {
        again = false;
        if (!(await flush())) return onStatus('offline');
        const start = changed;
        const data = cloudData(await fetchAccount(uid), uid, getState().gyms, avatarLink);
        if (!running) return;
        if (changed !== start || queue().length > 0) again = true;
        else {
          lastLoad = Date.now();
          onData(data);
          onStatus('ready');
        }
      } while (again);
    })()
      .catch((error: unknown) => running && onStatus(error instanceof Trouble ? error.status : 'offline'))
      .finally(() => {
        loading = null;
      })
      .then(() => {});
    return loading;
  };

  /** Refresh once things have been quiet for a moment, since changes tend to come in bunches. */
  const soon = () => {
    clearTimeout(nudge);
    nudge = setTimeout(() => void refresh(), 1000);
  };

  return {
    refresh,
    push(ops: CloudOp[]) {
      if (ops.length === 0) return;
      changed += 1;
      keep([...queue(), ...ops.map((op) => ({ ...op, n: makeId() }))]);
      void flush();
    },
    flush,
    unsent: () => queue().length,

    /** Start listening. Returns how to stop. */
    start() {
      running = true;
      void refresh();
      const db = client();
      const channel = db.channel(`topout-${makeId()}`);
      for (const table of ['climbs', 'likes', 'comments']) {
        channel.on('postgres_changes', { event: '*', schema: 'public', table }, soon);
      }
      channel.on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'chat_accepts' }, soon);
      channel.on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, ({ new: row }) => {
        const message = messageFrom(row as MessageRow, uid);
        const { people, posts } = getState();
        const complete = people.some((p) => p.id === message.withId) && (!message.climbId || posts.some((p) => p.id === message.climbId));
        if (!complete) return void refresh(); // brings the person or the climb along with it
        changed += 1; // an answer already on its way may not have it
        onMessage(message);
      });
      let joined = false;
      channel.subscribe((status) => {
        if (status !== 'SUBSCRIBED') return;
        if (joined) void refresh(); // back after a break: catch up on what was missed
        joined = true;
      });
      const back = () => {
        if (document.visibilityState === 'visible' && Date.now() - lastLoad > RETRY_MS) void refresh();
      };
      const online = () => void refresh();
      const retry = setInterval(() => queue().length > 0 && navigator.onLine && void flush(), RETRY_MS);
      document.addEventListener('visibilitychange', back);
      window.addEventListener('online', online);
      return () => {
        running = false;
        clearTimeout(nudge);
        clearInterval(retry);
        document.removeEventListener('visibilitychange', back);
        window.removeEventListener('online', online);
        void db.removeChannel(channel);
      };
    },

    /** Save your profile and wait for the answer. Gives back the profile as saved, or what went wrong. */
    async saveProfile(next: Profile): Promise<{ profile: Profile; problem?: string } | { problem: string; profile?: undefined }> {
      const state = getState();
      const db = client();
      let photo = next.photo;
      let avatar: { avatar_url: string | null } | undefined;
      let problem: string | undefined;
      if (photo !== state.profile?.photo) {
        try {
          avatar = { avatar_url: photo ? await uploadAvatar(uid, photo) : null };
          photo = avatar.avatar_url ? avatarLink(avatar.avatar_url) : undefined;
        } catch {
          photo = state.profile?.photo;
          problem = 'Your new picture couldn’t be uploaded. Everything else was saved.';
        }
      }
      const { error, status } = await db.from('profiles').update({ ...profileColumns(next, state), ...avatar }).eq('id', uid);
      if (error?.code === '23505') return { problem: 'That username is taken.' };
      if (error) return { problem: status === 0 ? 'Check your connection, then try again.' : 'Try again in a moment.' };
      if (avatar) void removeOldAvatars(uid, avatar.avatar_url).catch(() => {});
      return { profile: { ...next, photo }, problem };
    },

    /** For accounts that don't have one yet, such as those made in the Supabase dashboard. */
    async makeProfile(profile: Profile, gyms: Gym[]): Promise<string | null> {
      const { error } = await client().from('profiles').insert({ id: uid, ...profileColumns(profile, { ...getState(), gyms }) });
      if (error?.code === '23505') return 'That username is taken.';
      if (error) return 'Something went wrong. Try again in a moment.';
      await refresh();
      return null;
    },

    /** People whose name or username contains this. */
    async findPeople(text: string): Promise<{ people: Climber[]; gyms: Gym[] }> {
      const wanted = text.replace(/[^\p{L}\p{N}_. -]/gu, '').trim();
      if (!wanted) return { people: [], gyms: [] };
      const like = `"%${wanted}%"`;
      const found = rows<ProfileRow[]>(
        await client().from('profiles').select(PEOPLE).or(`username.ilike.${like},full_name.ilike.${like}`).neq('id', uid).limit(30),
      );
      const book = gymBook(getState().gyms);
      return { people: found.map((p) => climberFrom(p, book, [], avatarLink)), gyms: book.gyms };
    },

    /** Join a group by its code. Null: no group has it. */
    async joinGroup(code: string): Promise<string | null> {
      const id = rows<string | null>(await client().rpc('join_group', { code }));
      if (id) await refresh();
      return id;
    },

    /** Erase your files, then your account and every row in it. */
    async deleteAccount(): Promise<void> {
      await removeEverything(uid);
      const { error } = await client().rpc('delete_my_account');
      if (error) throw error;
    },
  };
}

/** Forget what's waiting to be sent. */
export function dropQueue(uid: string) {
  localStorage.removeItem(queueKey(uid));
}
