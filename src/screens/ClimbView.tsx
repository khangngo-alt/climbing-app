// Your climbs, filling the screen one at a time. Opened from the grid on your profile;
// swipe up or down for the next one.
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react';

import { Button, IconButton } from '../components/Button';
import { HoldGlow } from '../components/ClimbGrid';
import { ClimbSummary } from '../components/ClimbSummary';
import { PostActions, useLike } from '../components/PostActions';
import { VideoClip } from '../components/VideoClip';
import { useClimbers } from '../hooks/useClimbers';
import { useDraftActions } from '../hooks/useDraftActions';
import { useNow } from '../hooks/useNow';
import { usePostMenu } from '../hooks/usePostMenu';
import { myClimbs, type MyClimb } from '../lib/grid';
import { climbName, ME, outcomeOf, postDate, visiblePosts } from '../lib/logic';
import { useNav } from '../lib/nav';
import { useStore } from '../lib/store';

/** Not the post's own id: the same post may be in the feed underneath, and would play along. */
const clipOf = (id: string) => `view ${id}`;

/** Comments and the editor open over it and come back to it. `onTop`: nothing is. `single`: only this post, whoever made it. */
export function ClimbView({ id, onTop, single = false }: { id: string; onTop: boolean; single?: boolean }) {
  const { state } = useStore();
  const nav = useNav();
  const openMenu = usePostMenu();
  const scroller = useRef<HTMLDivElement>(null);
  const { nameOf } = useClimbers();
  const climbs = single
    ? visiblePosts(state, null).filter((p) => p.id === id).map((climb): MyClimb => ({ kind: 'post', id, at: climb.createdAt, climb }))
    : myClimbs(state, ME);
  // stays as it was on opening, so pinning a climb doesn't move it from under you
  const [order] = useState(() => climbs.map((c) => c.id));
  const items = order.flatMap((x) => climbs.find((c) => c.id === x) ?? []);
  const index = items.findIndex((c) => c.id === id);
  const item = items[index];
  const post = item?.kind === 'post' ? item.climb : undefined;
  const author = post && post.authorId !== ME ? nameOf(post.authorId) : null;

  const play = useEffectEvent(() => nav.setActiveClip(clipOf(id)));
  useEffect(() => {
    if (onTop) play();
  }, [onTop, id]);

  // deleted meanwhile, perhaps on another device
  const gone = !item && onTop;
  const leave = useEffectEvent(() => nav.close());
  useEffect(() => {
    if (gone) leave();
  }, [gone]);

  // keep the open climb in place at first, when the screen changes size, and when another one is deleted
  const align = useEffectEvent(() => {
    const el = scroller.current;
    if (el && index >= 0) el.scrollTop = index * el.clientHeight;
  });
  useLayoutEffect(() => {
    align();
    const watcher = new ResizeObserver(() => align());
    if (scroller.current) watcher.observe(scroller.current);
    return () => watcher.disconnect();
  }, [items.length]);

  const settling = useRef<number | undefined>(undefined);
  useEffect(() => () => clearTimeout(settling.current), []);
  const settled = useEffectEvent(() => {
    const el = scroller.current;
    if (!el || !onTop) return;
    const at = Math.round(el.scrollTop / el.clientHeight);
    // a finger may be holding it halfway
    if (Math.abs(el.scrollTop - at * el.clientHeight) > 2) return;
    const next = items[at];
    if (next && next.id !== id) nav.showClimb(next.id);
  });
  useEffect(() => {
    const el = scroller.current;
    const onScroll = () => {
      clearTimeout(settling.current);
      settling.current = window.setTimeout(() => settled(), 80);
    };
    el?.addEventListener('scroll', onScroll, { passive: true });
    return () => el?.removeEventListener('scroll', onScroll);
  }, []);

  if (!item) return null;
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${climbName(item.climb)}, ${outcomeOf(item.climb)}`}
      className="absolute inset-0 animate-appear overflow-hidden bg-black motion-reduce:animate-none"
    >
      <div ref={scroller} className="size-full snap-y snap-mandatory overflow-y-auto overscroll-contain [scrollbar-width:none]">
        {items.map((c, i) => (
          <section key={c.id} data-climb={c.id} inert={i !== index} aria-hidden={i !== index} className="relative h-full snap-start snap-always overflow-hidden">
            {Math.abs(i - index) <= 1 && <ClimbPage item={c} />}
          </section>
        ))}
      </div>

      <header className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-center justify-between bg-linear-to-b from-black/75 to-transparent px-2 pt-safe pb-8 *:pointer-events-auto">
        <IconButton icon="close" label="Close" onClick={nav.close} className="text-white" />
        <p className="text-[15px] font-semibold text-white">
          {author ?? (post ? (post.audience === 'me' ? 'Only you' : 'Your climb') : 'Draft')}
        </p>
        {post ? (
          <IconButton icon="more" label={author ? `Options for ${author}'s post` : 'Options for your post'} onClick={() => openMenu(post, nav.close)} className="text-white" />
        ) : (
          <span className="size-11" />
        )}
      </header>
    </div>
  );
}

function ClimbPage({ item }: { item: MyClimb }) {
  const { state } = useStore();
  const nav = useNav();
  const { nameOf } = useClimbers();
  const now = useNow();
  const draftActions = useDraftActions();
  const { id, climb } = item;
  const like = useLike(item.kind === 'post' ? item.climb : undefined);
  const tagged = (climb.taggedIds ?? []).filter((t) => !state.blockedIds.includes(t));
  return (
    <>
      {climb.video ? (
        <VideoClip
          video={climb.video}
          music={climb.music}
          active={nav.activeClip === clipOf(id)}
          onActivate={() => nav.setActiveClip(clipOf(id))}
          fill
          musicAt="top-[calc(env(safe-area-inset-top)+58px)] inset-x-4 justify-center"
          like={item.kind === 'post' ? like : undefined}
        />
      ) : (
        <HoldGlow color={climb.color} />
      )}

      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex flex-col gap-2 bg-linear-to-t from-black/90 via-black/70 to-transparent px-4 pt-20 pb-[calc(var(--safe-bottom)+16px)] text-white [&_button]:pointer-events-auto">
        <ClimbSummary climb={climb} />
        {climb.caption && <p className="line-clamp-3 text-[16px] leading-snug break-words">{climb.caption}</p>}
        {tagged.length > 0 && <p className="text-[13px] text-white/75">With {tagged.map(nameOf).join(', ')}</p>}
        {climb.music.kind === 'tag' && <p className="text-[13px] text-white/75">{climb.music.title}</p>}
        {item.kind === 'post' ? (
          <>
            <p className="text-[13px] text-white/75">
              <time dateTime={new Date(item.at).toISOString()}>{postDate(item.at, now)}</time>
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
    </>
  );
}
