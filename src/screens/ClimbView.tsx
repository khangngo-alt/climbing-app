// Your climbs, filling the screen one at a time. Opened from the grid on your profile;
// swipe up or down for the next one.
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react';

import { Button, IconButton } from '../components/Button';
import { HoldGlow } from '../components/ClimbGrid';
import { Icon } from '../components/Icon';
import { PostActions, useLike } from '../components/PostActions';
import { ClipFooter, ClipHeader, PostWords, songAt, useAuthor } from '../components/PostParts';
import { VideoClip } from '../components/VideoClip';
import { useDraftActions } from '../hooks/useDraftActions';
import { usePostMenu } from '../hooks/usePostMenu';
import { myClimbs, type MyClimb } from '../lib/grid';
import { climbName, ME, outcomeOf, visiblePosts } from '../lib/logic';
import { useNav } from '../lib/nav';
import { useStore } from '../lib/store';

/** Not the post's own id: the same post may be in the feed underneath, and would play along. */
const clipOf = (id: string) => `view ${id}`;

/** Comments and the editor open over it and come back to it. `onTop`: nothing is. `single`: only this post, whoever made it. */
export function ClimbView({ id, onTop, single = false }: { id: string; onTop: boolean; single?: boolean }) {
  const { state } = useStore();
  const nav = useNav();
  const scroller = useRef<HTMLDivElement>(null);
  const climbs = single
    ? visiblePosts(state, null).filter((p) => p.id === id).map((climb): MyClimb => ({ kind: 'post', id, at: climb.createdAt, climb }))
    : myClimbs(state, ME);
  // stays as it was on opening, so pinning a climb doesn't move it from under you
  const [order] = useState(() => climbs.map((c) => c.id));
  const items = order.flatMap((x) => climbs.find((c) => c.id === x) ?? []);
  const index = items.findIndex((c) => c.id === id);
  const item = items[index];
  const post = item?.kind === 'post' ? item.climb : undefined;
  const author = post && post.authorId !== ME ? post.authorId : null;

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
      className="absolute inset-0 flex animate-appear flex-col overflow-hidden bg-canvas pt-safe motion-reduce:animate-none"
    >
      <header className="relative flex min-h-11 shrink-0 items-center justify-center px-16 pb-2.5">
        <button type="button" aria-label="Close" onClick={nav.close} className="absolute top-0 left-4 flex size-11 items-center justify-center rounded-full border border-white/10 bg-raised press">
          <Icon name="back" />
        </button>
        <h1 className="truncate font-display text-[32px] leading-11">
          {!post ? 'Draft' : author ? 'Climb' : post.audience === 'me' ? 'Only you' : 'Your climb'}
          <span className="text-accent">.</span>
        </h1>
      </header>
      <div ref={scroller} className="min-h-0 flex-1 snap-y snap-mandatory overflow-y-auto overscroll-contain [scrollbar-width:none]">
        {items.map((c, i) => (
          <section key={c.id} data-climb={c.id} inert={i !== index} aria-hidden={i !== index} className="h-full snap-start snap-always overflow-hidden">
            {Math.abs(i - index) <= 1 && <ClimbPage item={c} />}
          </section>
        ))}
      </div>
    </div>
  );
}

/** The clip takes whatever height the words and buttons below it leave. */
function ClimbPage({ item }: { item: MyClimb }) {
  const nav = useNav();
  const openMenu = usePostMenu();
  const draftActions = useDraftActions();
  const { id, climb } = item;
  const post = item.kind === 'post' ? item.climb : undefined;
  const authorId = post?.authorId ?? ME;
  const mine = post?.authorId === ME;
  const { name } = useAuthor(authorId);
  const like = useLike(post);
  return (
    <div className="flex h-full flex-col">
      <div data-card className="relative min-h-0 flex-1 overflow-hidden rounded-3xl bg-black">
        {climb.video ? (
          <VideoClip
            video={climb.video}
            music={climb.music}
            active={nav.activeClip === clipOf(id)}
            onActivate={() => nav.setActiveClip(clipOf(id))}
            fill
            musicAt={songAt(mine)}
            like={post && like}
          />
        ) : (
          <HoldGlow color={climb.color} />
        )}
        <ClipHeader authorId={authorId} music={climb.music} hasClip={climb.video !== undefined} audience={mine ? (climb.audience ?? 'friends') : undefined}>
          {post && (
            <IconButton
              icon="more"
              label={mine ? 'Options for your post' : `Options for ${name}'s post`}
              onClick={(e) => openMenu(post, e.currentTarget, nav.close)}
              className="pointer-events-auto text-white"
            />
          )}
        </ClipHeader>
        <ClipFooter climb={climb} />
      </div>

      <div className="flex shrink-0 flex-col gap-1 px-4 pt-1.5 pb-[calc(var(--safe-bottom)+16px)]">
        {post && <PostActions post={post} like={like} />}
        <PostWords authorId={authorId} caption={climb.caption} taggedIds={climb.taggedIds} at={post && item.at} short />
        {item.kind === 'draft' && (
          <div className="mt-2 flex gap-2">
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
