-- Topout's database. Paste all of this into Supabase > SQL Editor and press Run.
-- Running it again is safe: it never drops a table or deletes data.
--
-- Row Level Security is on for every table. The key inside the app is public, so these
-- rules, not the app's code, are what keep people's data apart.

-- ------------------------------------------------------------------ tables

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9_.]{3,20}$'), -- the pattern also keeps it lowercase
  full_name text not null check (char_length(full_name) between 1 and 60),
  bio text not null default '' check (char_length(bio) <= 300),
  avatar_url text check (avatar_url like id::text || '/%'), -- a path in the avatars bucket
  home_gym text check (char_length(home_gym) <= 120),
  email text check (char_length(email) <= 254),   -- private: see the column grants below
  phone text check (char_length(phone) <= 40),    -- private: see the column grants below
  created_at timestamptz not null default now()
);

create table if not exists public.climbs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  -- Paths in the climb-videos bucket, always inside the owner's own folder. Without that check,
  -- someone could name another person's private file here and gain access to it.
  video_url text check (video_url like user_id::text || '/%' or video_url in ('demo/slab', 'demo/cave', 'demo/arete')),
  thumbnail_url text check (thumbnail_url like user_id::text || '/%'),
  v_grade integer not null check (v_grade between -1 and 12), -- -1 = VB, 12 = V12 and up
  hold_color text check (char_length(hold_color) <= 20),
  attempts integer not null default 1 check (attempts between 0 and 9999),
  outcome text not null check (outcome in ('flash', 'send', 'attempt')),
  style_tags text[] not null default '{}' check (style_tags <@ array['Slab', 'Overhang', 'Cave', 'Dyno', 'Crimpy', 'Slopers']),
  gym_name text check (char_length(gym_name) <= 120),
  caption text not null default '' check (char_length(caption) <= 500),
  -- for a built-in loop, song_id is the loop's name; for a name-only tag, only song_title is set
  music_kind text not null default 'none' check (music_kind in ('none', 'song', 'loop', 'tag')),
  song_id text check (char_length(song_id) <= 40),
  song_title text check (char_length(song_title) <= 300),
  song_artist text check (char_length(song_artist) <= 300),
  -- Apple's servers only: everyone who sees the post loads these
  song_artwork_url text check (song_artwork_url ~ '^(https://([a-z0-9-]+\.)+(mzstatic|apple)\.com/.*)?$'),
  song_preview_url text check (song_preview_url ~ '^https://([a-z0-9-]+\.)+(mzstatic|apple)\.com/'),
  song_store_url text check (song_store_url ~ '^https://([a-z0-9-]+\.)+apple\.com/'),
  song_start_sec numeric check (song_start_sec >= 0),
  song_duration_sec numeric check (song_duration_sec > 0), -- how much of the song is used
  song_length_sec numeric check (song_length_sec > 0),     -- how long the whole song is
  song_preview_start_sec numeric check (song_preview_start_sec >= 0), -- where to start in Apple's preview
  trim_start_sec numeric check (trim_start_sec >= 0),
  trim_end_sec numeric,
  cover_sec numeric check (cover_sec >= 0),
  tagged_ids uuid[] not null default '{}' check (cardinality(tagged_ids) <= 50),
  audience text not null default 'everyone' check (audience in ('everyone', 'me')),
  problem_id text check (char_length(problem_id) <= 60), -- the log entry made along with this post
  pinned_at timestamptz,                                 -- set while it's pinned to the owner's profile
  logged boolean not null default false,                 -- a draft whose attempts are already in the log
  is_draft boolean not null default false,
  deleted_at timestamptz,                                -- set while in Settings > Recently Deleted
  created_at timestamptz not null default now(),
  check (music_kind <> 'loop' or (song_id is not null and song_id in ('warm-up', 'send-train', 'slab-flow'))),
  check (music_kind <> 'song' or (song_id is not null and song_title is not null and song_preview_url is not null)),
  check ((trim_start_sec is null) = (trim_end_sec is null) and (trim_end_sec is null or trim_end_sec > trim_start_sec))
);
-- for databases made before these existed
alter table public.climbs add column if not exists song_preview_start_sec numeric check (song_preview_start_sec >= 0);
alter table public.climbs add column if not exists pinned_at timestamptz;
create index if not exists climbs_feed on public.climbs (created_at desc) where not is_draft and deleted_at is null and audience = 'everyone';
create index if not exists climbs_by_user on public.climbs (user_id, created_at desc);
create index if not exists climbs_by_video on public.climbs (video_url);
create index if not exists climbs_by_gym on public.climbs (lower(gym_name), created_at desc);
create index if not exists profiles_by_gym on public.profiles (lower(home_gym));
create index if not exists climbs_by_thumbnail on public.climbs (thumbnail_url);

create table if not exists public.follows (
  follower_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  following_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, following_id),
  check (follower_id <> following_id)
);

create table if not exists public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 60),
  invite_code text not null unique check (invite_code ~ '^[A-Z0-9]{6}$'),
  home_gym text check (char_length(home_gym) <= 120),
  is_public boolean not null default false,
  created_by uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.group_members (
  group_id uuid not null references public.groups (id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (group_id, user_id)
);
create index if not exists group_members_by_user on public.group_members (user_id);

create table if not exists public.likes (
  id uuid primary key default gen_random_uuid(),
  climb_id uuid not null references public.climbs (id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (climb_id, user_id)
);

create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  climb_id uuid not null references public.climbs (id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  text text not null check (char_length(text) between 1 and 500),
  created_at timestamptz not null default now()
);
create index if not exists comments_by_climb on public.comments (climb_id, created_at);

create table if not exists public.saved_songs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  song_id text not null,
  title text not null,
  artist text not null default '',
  artwork_url text,
  preview_url text not null,
  store_url text,
  length_sec numeric not null default 30,
  created_at timestamptz not null default now(),
  unique (user_id, song_id)
);

-- The private climbing log: one row per visit, with its problems and attempts as JSON.
create table if not exists public.sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  gym_name text,
  started_at timestamptz not null default now(),
  ended_at timestamptz, -- empty while you're still climbing
  problems jsonb not null default '[]' check (jsonb_typeof(problems) = 'array')
);
create index if not exists sessions_by_user on public.sessions (user_id, started_at desc);

create table if not exists public.blocks (
  blocker_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  blocked_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
create index if not exists blocks_by_blocked on public.blocks (blocked_id);

-- Messages between two people. Nobody may change or delete one: see can_message() below for why.
create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  recipient_id uuid not null references public.profiles (id) on delete cascade,
  text text not null default '' check (char_length(text) <= 1000),
  has_climb boolean not null default false,                          -- stays true when the climb is deleted
  climb_id uuid references public.climbs (id) on delete set null,
  created_at timestamptz not null default now(),
  check (sender_id <> recipient_id),
  check (text <> '' or has_climb),
  check (climb_id is null or has_climb)
);
create index if not exists messages_by_sender on public.messages (sender_id, recipient_id, created_at desc);
create index if not exists messages_by_recipient on public.messages (recipient_id, created_at desc);
create index if not exists messages_by_climb on public.messages (climb_id);

-- "other_id may write to me", said by pressing Accept. Adding someone or answering them says the same.
create table if not exists public.chat_accepts (
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  other_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, other_id)
);
create index if not exists chat_accepts_by_other on public.chat_accepts (other_id);

-- How far you've read each conversation, and up to when you deleted it. Only you can see this.
create table if not exists public.chat_reads (
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  other_id uuid not null references public.profiles (id) on delete cascade,
  read_at timestamptz,
  cleared_at timestamptz,
  primary key (user_id, other_id)
);

-- Read these in the dashboard (Table Editor > reports). There's no moderation screen in the app.
create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  reported_user_id uuid references public.profiles (id) on delete cascade,
  climb_id uuid references public.climbs (id) on delete set null,
  comment_id uuid references public.comments (id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.reports add column if not exists message_id uuid references public.messages (id) on delete set null;
create index if not exists reports_by_reporter on public.reports (reporter_id);

-- ------------------------------------------------------------------ functions
-- "security definer" functions skip the row rules, so each one checks who's asking and gives back very little.

/* Has either of us blocked the other? */
create or replace function public.blocked_between(other uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.blocks
    where (blocker_id = (select auth.uid()) and blocked_id = other)
       or (blocker_id = other and blocked_id = (select auth.uid()))
  );
$$;

create or replace function public.is_group_member(gid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.group_members where group_id = gid and user_id = (select auth.uid()));
$$;

/*
  May I send this message? Always, if they added me, accepted me or have written to me. Otherwise
  only as the first one. The message itself doesn't count, so sending it again after a lost answer works.
  The lock makes several sent at the same moment wait for each other.
*/
create or replace function public.can_message(message_id uuid, recipient uuid) returns boolean
language plpgsql volatile security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
begin
  if me is null or public.blocked_between(recipient) then
    return false;
  end if;
  if exists (select 1 from public.follows f where f.follower_id = recipient and f.following_id = me)
    or exists (select 1 from public.chat_accepts a where a.user_id = recipient and a.other_id = me)
    or exists (select 1 from public.messages m where m.sender_id = recipient and m.recipient_id = me)
  then
    return true;
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(me::text || recipient::text, 0));
  return not exists (select 1 from public.messages m where m.sender_id = me and m.recipient_id = recipient and m.id <> message_id);
end;
$$;

/*
  Shared climbs from your home gym: filmed there, or by people who climb there. Not "security definer",
  so the row rules for climbs still apply.
*/
create or replace function public.gym_feed() returns setof public.climbs
language sql stable set search_path = '' as $$
  with home as (select lower(home_gym) as gym from public.profiles where id = (select auth.uid()))
  select c.* from public.climbs c, home
  where not c.is_draft and c.deleted_at is null and c.audience = 'everyone'
    and (lower(c.gym_name) = home.gym or c.user_id in (select p.id from public.profiles p where lower(p.home_gym) = home.gym))
  order by c.created_at desc
  limit 50;
$$;

/* Asked while signing up, before there's an account. */
create or replace function public.username_available(name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select not exists (select 1 from public.profiles where username = lower(name));
$$;

/* Your whole profile, including the email and phone number nobody else can read. */
create or replace function public.my_profile() returns setof public.profiles
language sql stable security definer set search_path = '' as $$
  select * from public.profiles where id = (select auth.uid());
$$;

/* Join with an invite code. Gives back the group's id, or nothing if no group has that code. */
create or replace function public.join_group(code text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  found_id uuid;
begin
  if (select auth.uid()) is null then
    raise exception 'Sign in first';
  end if;
  select g.id into found_id from public.groups g where g.invite_code = upper(code);
  if found_id is not null then
    insert into public.group_members (group_id, user_id) values (found_id, (select auth.uid())) on conflict do nothing;
  end if;
  return found_id;
end;
$$;

/* Erases your account and, through the cascades above, every row you own. The app deletes your files first. */
create or replace function public.delete_my_account() returns void
language sql security definer set search_path = '' as $$
  delete from auth.users where id = (select auth.uid());
$$;

/* Makes the profile in the same step as the account. A taken username stops the sign-up. */
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- accounts made in the dashboard have no username; the app asks for one when they log in
  if new.raw_user_meta_data ->> 'username' is not null then
    insert into public.profiles (id, username, full_name, home_gym, email)
    values (
      new.id,
      lower(new.raw_user_meta_data ->> 'username'),
      coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), new.raw_user_meta_data ->> 'username'),
      nullif(new.raw_user_meta_data ->> 'home_gym', ''),
      new.email
    );
  end if;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

revoke execute on function public.blocked_between(uuid), public.is_group_member(uuid), public.username_available(text),
  public.my_profile(), public.join_group(text), public.delete_my_account(), public.handle_new_user(),
  public.can_message(uuid, uuid), public.gym_feed() from public, anon, authenticated;
grant execute on function public.username_available(text) to anon, authenticated;
grant execute on function public.blocked_between(uuid), public.is_group_member(uuid), public.my_profile(),
  public.join_group(text), public.delete_my_account(), public.can_message(uuid, uuid), public.gym_feed() to authenticated;

-- ------------------------------------------------------------------ who may touch which table

revoke all on public.profiles, public.climbs, public.follows, public.groups, public.group_members, public.likes, public.comments,
  public.saved_songs, public.sessions, public.blocks, public.reports, public.messages, public.chat_accepts, public.chat_reads from anon, authenticated;
grant all on public.profiles, public.climbs, public.follows, public.groups, public.group_members, public.likes, public.comments,
  public.saved_songs, public.sessions, public.blocks, public.reports, public.messages, public.chat_accepts, public.chat_reads to service_role;

grant select, insert, update, delete on public.climbs, public.sessions, public.saved_songs to authenticated;
grant select, insert, delete on public.follows, public.groups, public.group_members, public.likes, public.comments, public.blocks to authenticated;
grant select, insert on public.reports, public.chat_accepts to authenticated;
grant select, insert, update on public.chat_reads to authenticated;
-- created_at is left out, so nobody can backdate a message
grant select, insert (id, sender_id, recipient_id, text, has_climb, climb_id) on public.messages to authenticated;

-- Row rules can't hide single columns, so email and phone are simply left out of what people may read.
grant select (id, username, full_name, bio, avatar_url, home_gym, created_at) on public.profiles to authenticated;
grant insert (id, username, full_name, bio, avatar_url, home_gym, email, phone) on public.profiles to authenticated;
grant update (username, full_name, bio, avatar_url, home_gym, email, phone) on public.profiles to authenticated;

-- ------------------------------------------------------------------ row rules

alter table public.profiles enable row level security;
alter table public.climbs enable row level security;
alter table public.follows enable row level security;
alter table public.groups enable row level security;
alter table public.group_members enable row level security;
alter table public.likes enable row level security;
alter table public.comments enable row level security;
alter table public.saved_songs enable row level security;
alter table public.sessions enable row level security;
alter table public.blocks enable row level security;
alter table public.reports enable row level security;
alter table public.messages enable row level security;
alter table public.chat_accepts enable row level security;
alter table public.chat_reads enable row level security;

drop policy if exists "climbers can see profiles" on public.profiles;
create policy "climbers can see profiles" on public.profiles for select to authenticated using (true);
drop policy if exists "make your own profile" on public.profiles;
create policy "make your own profile" on public.profiles for insert to authenticated with check (id = (select auth.uid()));
drop policy if exists "edit your own profile" on public.profiles;
create policy "edit your own profile" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

drop policy if exists "see shared climbs and your own" on public.climbs;
create policy "see shared climbs and your own" on public.climbs for select to authenticated using (
  user_id = (select auth.uid())
  or (not is_draft and deleted_at is null and audience = 'everyone' and not public.blocked_between(user_id))
);
drop policy if exists "add your own climbs" on public.climbs;
create policy "add your own climbs" on public.climbs for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists "edit your own climbs" on public.climbs;
create policy "edit your own climbs" on public.climbs for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "delete your own climbs" on public.climbs;
create policy "delete your own climbs" on public.climbs for delete to authenticated using (user_id = (select auth.uid()));

drop policy if exists "see follows you're part of" on public.follows;
create policy "see follows you're part of" on public.follows for select to authenticated
  using ((select auth.uid()) in (follower_id, following_id));
drop policy if exists "follow people" on public.follows;
create policy "follow people" on public.follows for insert to authenticated
  with check (follower_id = (select auth.uid()) and not public.blocked_between(following_id));
drop policy if exists "unfollow people" on public.follows;
create policy "unfollow people" on public.follows for delete to authenticated using (follower_id = (select auth.uid()));

drop policy if exists "see public groups and your own" on public.groups;
create policy "see public groups and your own" on public.groups for select to authenticated
  using (is_public or created_by = (select auth.uid()) or public.is_group_member(id));
drop policy if exists "make groups" on public.groups;
create policy "make groups" on public.groups for insert to authenticated with check (created_by = (select auth.uid()));
drop policy if exists "delete groups you made" on public.groups;
create policy "delete groups you made" on public.groups for delete to authenticated using (created_by = (select auth.uid()));

-- the inner lookup follows the rules for groups, so members of a private group stay hidden from outsiders
drop policy if exists "see members of groups you can see" on public.group_members;
create policy "see members of groups you can see" on public.group_members for select to authenticated
  using (exists (select 1 from public.groups g where g.id = group_id));
-- private groups are joined through join_group(); whoever made a group can add people they follow
drop policy if exists "join public groups, fill your own" on public.group_members;
create policy "join public groups, fill your own" on public.group_members for insert to authenticated with check (
  exists (
    select 1 from public.groups g
    where g.id = group_id
      and (
        (user_id = (select auth.uid()) and (g.is_public or g.created_by = (select auth.uid()) or public.is_group_member(g.id)))
        or (
          g.created_by = (select auth.uid())
          and exists (select 1 from public.follows f where f.follower_id = (select auth.uid()) and f.following_id = user_id)
          and not public.blocked_between(user_id)
        )
      )
  )
);
drop policy if exists "leave groups" on public.group_members;
create policy "leave groups" on public.group_members for delete to authenticated using (
  user_id = (select auth.uid())
  or exists (select 1 from public.groups g where g.id = group_id and g.created_by = (select auth.uid()))
);

-- likes and comments show wherever their climb does, except between people who blocked each other
drop policy if exists "see likes" on public.likes;
create policy "see likes" on public.likes for select to authenticated
  using (exists (select 1 from public.climbs c where c.id = climb_id) and not public.blocked_between(user_id));
drop policy if exists "like climbs you can see" on public.likes;
create policy "like climbs you can see" on public.likes for insert to authenticated
  with check (user_id = (select auth.uid()) and exists (select 1 from public.climbs c where c.id = climb_id));
drop policy if exists "take back your likes" on public.likes;
create policy "take back your likes" on public.likes for delete to authenticated using (user_id = (select auth.uid()));

drop policy if exists "see comments" on public.comments;
create policy "see comments" on public.comments for select to authenticated
  using (exists (select 1 from public.climbs c where c.id = climb_id) and not public.blocked_between(user_id));
drop policy if exists "comment on climbs you can see" on public.comments;
create policy "comment on climbs you can see" on public.comments for insert to authenticated
  with check (user_id = (select auth.uid()) and exists (select 1 from public.climbs c where c.id = climb_id));
drop policy if exists "delete your comments" on public.comments;
create policy "delete your comments" on public.comments for delete to authenticated using (user_id = (select auth.uid()));

drop policy if exists "your saved songs" on public.saved_songs;
create policy "your saved songs" on public.saved_songs for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "your log" on public.sessions;
create policy "your log" on public.sessions for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "your blocks" on public.blocks;
create policy "your blocks" on public.blocks for all to authenticated
  using (blocker_id = (select auth.uid())) with check (blocker_id = (select auth.uid()));

-- blocking hides a conversation from both people
drop policy if exists "see your messages" on public.messages;
create policy "see your messages" on public.messages for select to authenticated using (
  (sender_id = (select auth.uid()) and not public.blocked_between(recipient_id))
  or (recipient_id = (select auth.uid()) and not public.blocked_between(sender_id))
);
drop policy if exists "send messages" on public.messages;
create policy "send messages" on public.messages for insert to authenticated with check (
  sender_id = (select auth.uid())
  and has_climb = (climb_id is not null)
  -- only climbs that are shared: a message never opens up a private one
  and (climb_id is null or exists (
    select 1 from public.climbs c where c.id = climb_id and not c.is_draft and c.deleted_at is null and c.audience = 'everyone'
  ))
  and public.can_message(id, recipient_id)
);
drop policy if exists "see who accepted whom" on public.chat_accepts;
create policy "see who accepted whom" on public.chat_accepts for select to authenticated using ((select auth.uid()) in (user_id, other_id));
drop policy if exists "accept people" on public.chat_accepts;
create policy "accept people" on public.chat_accepts for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists "your place in conversations" on public.chat_reads;
create policy "your place in conversations" on public.chat_reads for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

drop policy if exists "see your reports" on public.reports;
create policy "see your reports" on public.reports for select to authenticated using (reporter_id = (select auth.uid()));
drop policy if exists "report things" on public.reports;
create policy "report things" on public.reports for insert to authenticated with check (reporter_id = (select auth.uid()));

-- ------------------------------------------------------------------ files
-- climb-videos is private: the app asks for a link that expires. avatars are public, like on most apps.

insert into storage.buckets (id, name, public) values ('climb-videos', 'climb-videos', false), ('avatars', 'avatars', true)
  on conflict (id) do nothing;

drop policy if exists "topout: add files to your folder" on storage.objects;
create policy "topout: add files to your folder" on storage.objects for insert to authenticated
  with check (bucket_id in ('climb-videos', 'avatars') and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "topout: replace your files" on storage.objects;
create policy "topout: replace your files" on storage.objects for update to authenticated
  using (bucket_id in ('climb-videos', 'avatars') and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id in ('climb-videos', 'avatars') and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "topout: delete your files" on storage.objects;
create policy "topout: delete your files" on storage.objects for delete to authenticated
  using (bucket_id in ('climb-videos', 'avatars') and (storage.foldername(name))[1] = (select auth.uid())::text);
-- the lookup in climbs follows that table's rules: if you can't see the post, you can't open its clip
drop policy if exists "topout: watch clips you can see" on storage.objects;
create policy "topout: watch clips you can see" on storage.objects for select to authenticated using (
  (bucket_id in ('climb-videos', 'avatars') and (storage.foldername(name))[1] = (select auth.uid())::text)
  or (
    bucket_id = 'climb-videos'
    and (
      exists (select 1 from public.climbs c where c.video_url = objects.name)
      or exists (select 1 from public.climbs c where c.thumbnail_url = objects.name)
    )
  )
);

-- ------------------------------------------------------------------ live updates

do $$
declare
  t text;
begin
  foreach t in array array['climbs', 'likes', 'comments', 'messages', 'chat_accepts'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end;
$$;

-- tell the API about the new tables right away
notify pgrst, 'reload schema';
