// What a post looks like around its clip, shared by the feed and the page of a single climb:
// a header and summary written over the clip, and people's words below it.
import type { ReactNode } from 'react';

import { useClimbers } from '../hooks/useClimbers';
import { useNow } from '../hooks/useNow';
import { ME, postDate } from '../lib/logic';
import { isPlayable } from '../lib/musicService';
import { useStore } from '../lib/store';
import type { Post } from '../types';
import { Avatar } from './Avatar';
import { ClimbSummary } from './ClimbSummary';
import { Icon } from './Icon';
import { MusicLine } from './MusicLine';

export function useAuthor(authorId: string) {
  const { state } = useStore();
  const { find, nameOf } = useClimbers();
  if (authorId === ME) return { name: state.profile?.name ?? 'You', username: state.profile?.username, photo: state.profile?.photo };
  const climber = find(authorId);
  return { name: nameOf(authorId), username: climber?.username, photo: climber?.photo };
}

/** Where the player writes the song: under the name in ClipHeader, clear of what's on its right. */
export const songAt = (mine: boolean) => `top-[34px] left-[68px] ${mine ? 'right-24' : 'right-14'}`;

/** Who climbed it, over the top of the clip. `audience`: for your own posts, shows who can see it. */
export function ClipHeader({
  authorId,
  music,
  hasClip,
  audience,
  children,
}: {
  authorId: string;
  music: Post['music'];
  hasClip: boolean;
  audience?: Post['audience'];
  /** the ··· button */
  children?: ReactNode;
}) {
  const { cloud } = useStore();
  const { name, username, photo } = useAuthor(authorId);
  const handle = <span className="tracking-tight text-white/60">@{username}</span>;
  // the player writes this line itself, because it knows whether the song is playing
  const playerNamesSong = hasClip && isPlayable(music);
  const [icon, seenBy] = audience === 'me' ? (['lock', 'Only you can see this'] as const) : cloud ? (['globe', 'Everyone can see this'] as const) : (['friends', 'Your friends can see this'] as const);
  return (
    <header className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-start gap-3 bg-linear-to-b from-black/85 via-black/55 to-transparent pt-3 pr-1 pb-10 pl-4 text-white">
      <Avatar name={name} photo={photo} size={40} />
      <div className="min-w-0 flex-1">
        <p className="flex h-5.5 items-baseline gap-1.5 text-[17px] leading-5.5 font-semibold">
          <span className="truncate">{name}</span>
          {music.kind !== 'none' && <span className="max-w-1/2 shrink-0 truncate text-[13px] font-normal">{handle}</span>}
        </p>
        {music.kind === 'none' ? <p className="truncate text-[14px] leading-5">{handle}</p> : !playerNamesSong && <MusicLine music={music} />}
      </div>
      {audience && (
        <span role="img" aria-label={seenBy} className="flex h-11 w-7 items-center justify-center text-white/80">
          <Icon name={icon} size={17} />
        </span>
      )}
      {children}
    </header>
  );
}

/** What was climbed, over the bottom of the clip. */
export function ClipFooter({ climb }: { climb: Parameters<typeof ClimbSummary>[0]['climb'] }) {
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 bg-linear-to-t from-black/90 via-black/60 to-transparent pt-20 pr-14 pb-4 pl-4">
      <ClimbSummary climb={climb} />
    </div>
  );
}

/** Caption, who came along and when. */
export function PostWords({ authorId, caption, taggedIds = [], at, short }: { authorId: string; caption: string; taggedIds?: string[]; at?: number; short?: boolean }) {
  const { state } = useStore();
  const { nameOf } = useClimbers();
  const now = useNow();
  const { name } = useAuthor(authorId);
  const tagged = taggedIds.filter((id) => !state.blockedIds.includes(id));
  return (
    <>
      {caption && (
        <p className={`text-[15px] leading-snug break-words ${short ? 'line-clamp-3' : ''}`}>
          <span className="mr-1.5 font-semibold">{name}</span>
          <span className="text-chalk/75">{caption}</span>
        </p>
      )}
      {tagged.length > 0 && <p className="text-[13px] text-muted">With {tagged.map(nameOf).join(', ')}</p>}
      {at !== undefined && (
        <p className="text-[13px] text-muted">
          <time dateTime={new Date(at).toISOString()}>{postDate(at, now)}</time>
        </p>
      )}
    </>
  );
}
