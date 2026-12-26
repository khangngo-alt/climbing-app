// One of your climbs, filling the screen. Opened from the grid on your profile.
import { useEffect, useEffectEvent } from 'react';

import { Button, IconButton } from '../components/Button';
import { ClimbBadges } from '../components/ClimbBadges';
import { NoClip } from '../components/ClimbGrid';
import { PostActions, useLike } from '../components/PostActions';
import { VideoClip } from '../components/VideoClip';
import { useClimbers } from '../hooks/useClimbers';
import { useDraftActions } from '../hooks/useDraftActions';
import { useGymName } from '../hooks/useGymName';
import { useNow } from '../hooks/useNow';
import { usePostMenu } from '../hooks/usePostMenu';
import { myClimbs } from '../lib/grid';
import { climbName, ME, outcomeOf, plural, postDate } from '../lib/logic';
import { useNav } from '../lib/nav';
import { useStore } from '../lib/store';

/** Comments and the editor open over it and come back to it. `onTop`: neither is open. `hidden`: the editor covers it all. */
export function ClimbView({ id, onTop, hidden }: { id: string; onTop: boolean; hidden: boolean }) {
  const { state } = useStore();
  const nav = useNav();
  const { nameOf } = useClimbers();
  const gymName = useGymName();
  const now = useNow();
  const openMenu = usePostMenu();
  const draftActions = useDraftActions();
  const item = myClimbs(state, ME).find((c) => c.id === id);
  const post = item?.kind === 'post' ? item.climb : undefined;
  const like = useLike(post);

  const play = useEffectEvent(() => nav.setActiveClip(id));
  useEffect(() => {
    if (onTop) play();
  }, [onTop]);

  // deleted meanwhile, perhaps on another device
  const gone = !item && onTop;
  const leave = useEffectEvent(() => nav.close());
  useEffect(() => {
    if (gone) leave();
  }, [gone]);
  if (!item) return null;

  const { climb } = item;
  const tagged = (climb.taggedIds ?? []).filter((t) => !state.blockedIds.includes(t));
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${climbName(climb)}, ${outcomeOf(climb)}`}
      inert={!onTop}
      // where the clip's own labels start, below the buttons along the top
      className={`absolute inset-0 animate-appear overflow-hidden bg-black [--clip-inset:calc(env(safe-area-inset-top)+52px)] motion-reduce:animate-none ${hidden ? 'invisible' : ''}`}
    >
      {climb.video ? (
        <VideoClip
          video={climb.video}
          music={climb.music}
          active={nav.activeClip === id}
          onActivate={() => nav.setActiveClip(id)}
          fill
          gym={climb.gymId ? gymName(climb.gymId) : ''}
          like={post && like}
        />
      ) : (
        <NoClip grade={climb.grade} color={climb.color} className="text-[96px]" />
      )}

      <header className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-center justify-between bg-linear-to-b from-black/75 to-transparent px-2 pt-safe pb-8 *:pointer-events-auto">
        <IconButton icon="close" label="Close" onClick={nav.close} className="text-white" />
        <p className="text-[15px] font-semibold text-white">
          {post ? (post.audience === 'me' ? 'Only you' : 'Your climb') : 'Draft'}
        </p>
        {post ? (
          <IconButton icon="more" label="Options for your post" onClick={() => openMenu(post, nav.close)} className="text-white" />
        ) : (
          <span className="size-11" />
        )}
      </header>

      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex flex-col gap-2 bg-linear-to-t from-black/90 via-black/70 to-transparent px-4 pt-20 pb-[calc(var(--safe-bottom)+16px)] text-white [&_button]:pointer-events-auto">
        <ClimbBadges post={climb} />
        {climb.caption && <p className="line-clamp-3 text-[16px] leading-snug break-words">{climb.caption}</p>}
        {tagged.length > 0 && <p className="text-[13px] text-white/75">With {tagged.map(nameOf).join(', ')}</p>}
        {climb.music.kind === 'tag' && <p className="text-[13px] text-white/75">{climb.music.title}</p>}
        {item.kind === 'post' ? (
          <>
            <p className="text-[13px] text-white/75">
              <time dateTime={new Date(item.at).toISOString()}>{postDate(item.at, now)}</time>
              {climb.attempts > 1 && ` · ${plural(climb.attempts, 'try', 'tries')}`}
            </p>
            <PostActions post={item.climb} like={like} />
          </>
        ) : (
          <div className="mt-1 flex gap-2">
            <Button kind="primary" className="flex-1" onClick={() => draftActions.resume(item.climb)}>
              Finish and post
            </Button>
            <Button kind="danger" onClick={() => draftActions.remove(item.climb, nav.close)}>
              Delete draft
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
