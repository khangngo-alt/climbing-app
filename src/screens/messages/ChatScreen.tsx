// A conversation with one other climber.
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';

import { Avatar } from '../../components/Avatar';
import { Button, IconButton } from '../../components/Button';
import { HoldGlow } from '../../components/ClimbGrid';
import { ClipThumb } from '../../components/ClipThumb';
import { useDialog } from '../../components/Dialog';
import { DragSheet } from '../../components/DragSheet';
import { OUTCOME_LOOK } from '../../data/outcomes';
import { useClimbers } from '../../hooks/useClimbers';
import { useNow } from '../../hooks/useNow';
import { useSendMessage } from '../../hooks/useSendMessage';
import { useVideoSource } from '../../hooks/useVideoSource';
import { climbName, gradeLabel, isOpenTo, isRequest, MAX_MESSAGE, mayWrite, ME, messagesWith, outcomeOf, postDate, visiblePosts } from '../../lib/logic';
import { useNav } from '../../lib/nav';
import { useStore } from '../../lib/store';
import type { Message, Post } from '../../types';

const HOUR = 60 * 60 * 1000;

export function ChatScreen({ withId }: { withId: string }) {
  const { state, dispatch, cloud } = useStore();
  const { find } = useClimbers();
  const nav = useNav();
  const dialog = useDialog();
  const now = useNow();
  const send = useSendMessage();
  // someone found by searching is forgotten at the next sync, unless there's a message by then
  const [asOpened] = useState(() => find(withId));
  const person = find(withId) ?? asOpened;
  const name = person?.name ?? 'Climber';
  const firstName = name.split(' ')[0];
  const [text, setText] = useState('');
  const [climbId, setClimbId] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const list = useRef<HTMLDivElement>(null);

  const messages = messagesWith(state, withId);
  const request = isRequest(state, withId);
  const allowed = !cloud || mayWrite(state, withId);
  const attached = state.posts.find((p) => p.id === climbId);
  const newest = messages.at(-1)?.id;

  // what's on screen counts as read
  const onTop = nav.overlay?.kind === 'chat';
  const read = useEffectEvent(() => dispatch({ type: 'readChat', withId }));
  useEffect(() => {
    if (onTop) read();
  }, [newest, onTop]);

  // blocked from one of their climbs, opened from here
  const blocked = onTop && state.blockedIds.includes(withId);
  const leave = useEffectEvent(() => nav.close());
  useEffect(() => {
    if (blocked) leave();
  }, [blocked]);

  const toEnd = () => {
    if (list.current) list.current.scrollTop = list.current.scrollHeight;
  };
  useLayoutEffect(toEnd, [newest]);
  // the keyboard makes the list shorter
  useEffect(() => {
    const watcher = new ResizeObserver(toEnd);
    if (list.current) watcher.observe(list.current);
    return () => watcher.disconnect();
  }, []);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!send(withId, text, attached?.id)) return;
    setText('');
    setClimbId(null);
  };

  const block = () => {
    nav.close();
    dispatch({ type: 'block', climberId: withId });
  };
  const report = () => {
    const about = messages.filter((m) => !m.mine).at(-1);
    if (about) dispatch({ type: 'reportMessage', messageId: about.id });
    block();
    dialog({
      title: 'Reported and blocked',
      message: cloud ? 'Thanks. The report went to the people who run Topout.' : 'In the demo, the report stays on your phone.',
      choices: [{ label: 'OK' }],
    });
  };
  const remove = () => {
    nav.close();
    dispatch({ type: 'deleteChat', withId });
  };
  const openMenu = () =>
    dialog({
      title: name,
      choices: [
        ...(messages.length > 0 ? [{ label: 'Delete conversation', kind: 'danger' as const, onClick: remove }] : []),
        ...(messages.some((m) => !m.mine) ? [{ label: 'Report and block', kind: 'danger' as const, onClick: report }] : []),
        { label: `Block ${name}`, kind: 'danger', onClick: block },
        { label: 'Cancel' },
      ],
    });

  const hint = !cloud
    ? 'This is the demo: sample climbers can’t answer.'
    : cloud.status === 'offline'
      ? 'You’re offline. Messages go out when you’re back.'
      : !isOpenTo(state, withId) && allowed
        ? `${firstName} hasn’t added you, so this arrives as a request. You can send one message until ${firstName} accepts.`
        : null;

  return (
    <div role="dialog" aria-modal="true" aria-label={`Conversation with ${name}`} className="absolute inset-0 flex flex-col bg-canvas pt-safe">
      <header className="flex min-h-14 items-center gap-2 border-b border-line px-1.5">
        <IconButton icon="back" label="Back" onClick={nav.close} />
        <Avatar name={name} photo={person?.photo} />
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-[16px] leading-tight font-bold">{name}</h1>
          {person && <p className="truncate text-[13px] text-muted">@{person.username}</p>}
        </div>
        <IconButton icon="more" label={`Options for ${name}`} onClick={openMenu} />
      </header>

      <div ref={list} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4">
        <ol className="flex flex-col gap-1.5">
          {messages.map((m, i) => (
            <li key={m.id} className={`flex flex-col gap-1.5 ${m.mine ? 'items-end' : 'items-start'}`}>
              {(i === 0 || m.at - messages[i - 1].at > HOUR) && (
                <time dateTime={new Date(m.at).toISOString()} className="self-center py-2 text-[12px] text-muted">
                  {postDate(m.at, now)}
                </time>
              )}
              {m.hasClimb && <SentClimb message={m} />}
              {m.text && (
                <p className={`max-w-[80%] rounded-3xl px-4 py-2.5 text-[16px] leading-snug break-words whitespace-pre-line ${m.mine ? 'bg-accent text-on-accent' : 'bg-raised'}`}>
                  <span className="sr-only">{m.mine ? 'You: ' : `${firstName}: `}</span>
                  {m.text}
                </p>
              )}
            </li>
          ))}
        </ol>
      </div>

      <footer className="border-t border-line px-3 pt-2 pb-[calc(var(--safe-bottom)+8px)]">
        {request ? (
          <div className="flex flex-col gap-2 px-1 pb-1">
            <p className="text-[13px] text-muted">{firstName} wants to write to you. Accept to answer.</p>
            <Button kind="primary" onClick={() => dispatch({ type: 'acceptChat', withId })}>
              Accept
            </Button>
            <div className="flex gap-2">
              <Button className="flex-1" onClick={remove}>
                Delete
              </Button>
              <Button className="flex-1" kind="danger" onClick={block}>
                Block
              </Button>
            </div>
          </div>
        ) : !allowed ? (
          <p role="status" className="px-3 py-3 text-center text-[14px] text-muted">
            You can send more once {firstName} accepts.
          </p>
        ) : (
          <form onSubmit={submit} className="flex flex-col gap-2">
            {hint && <p className="px-2 text-[13px] text-muted">{hint}</p>}
            {attached && (
              <div className="flex items-center gap-2 self-start rounded-2xl bg-raised py-1 pr-0.5 pl-3">
                <span className="text-[14px] font-semibold">Climb: {climbName(attached)}</span>
                <IconButton icon="close" label="Remove climb" className="text-muted" onClick={() => setClimbId(null)} />
              </div>
            )}
            <div className="flex items-end gap-1.5">
              <IconButton icon="gallery" label="Send a climb" className="text-muted" onClick={() => setPicking(true)} />
              <div className="flex min-h-11 min-w-0 flex-1 items-center rounded-3xl border border-line bg-raised/70 pr-1 pl-4">
                <input
                  className="min-h-11 min-w-0 flex-1 bg-transparent text-base outline-none"
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder="Message…"
                  aria-label="Message"
                  maxLength={MAX_MESSAGE}
                  enterKeyHint="send"
                />
                {(text.trim() || attached) && (
                  <button type="submit" className="min-h-11 rounded-full px-3 text-[15px] font-bold text-accent press">
                    Send
                  </button>
                )}
              </div>
            </div>
          </form>
        )}
      </footer>

      {picking && (
        <PickClimb
          onClose={() => setPicking(false)}
          onPick={(id) => {
            setClimbId(id);
            setPicking(false);
          }}
        />
      )}
    </div>
  );
}

/** Your shared climbs, to send one. */
function PickClimb({ onPick, onClose }: { onPick: (id: string) => void; onClose: () => void }) {
  const { state } = useStore();
  const mine = visiblePosts(state, null).filter((p) => p.authorId === ME && p.audience !== 'me');
  return (
    <DragSheet title="Send a climb" onClose={onClose}>
      {mine.length === 0 ? (
        <p className="px-8 py-14 text-center text-[15px] text-muted">You haven’t shared a climb yet. “Only me” climbs can’t be sent.</p>
      ) : (
        <ul className="grid grid-cols-3 gap-0.5">
          {mine.map((post) => (
            <li key={post.id}>
              <ClimbTile post={post} label={`Send ${climbName(post)}, ${outcomeOf(post)}`} onClick={() => onPick(post.id)} className="aspect-3/4 w-full" />
            </li>
          ))}
        </ul>
      )}
    </DragSheet>
  );
}

function SentClimb({ message }: { message: Message }): ReactNode {
  const { state } = useStore();
  const nav = useNav();
  const post = visiblePosts(state, null).find((p) => p.id === message.climbId);
  if (!post) return <p className="rounded-3xl border border-line px-4 py-2.5 text-[14px] text-muted">This climb isn’t available.</p>;
  return (
    <ClimbTile
      post={post}
      label={`Open ${climbName(post)}, ${outcomeOf(post)}`}
      onClick={() => nav.open({ kind: 'climb', id: post.id, single: true })}
      className="aspect-3/4 w-44 rounded-3xl"
    />
  );
}

function ClimbTile({ post, label, onClick, className }: { post: Post; label: string; onClick: () => void; className: string }) {
  const src = useVideoSource(post.video);
  const outcome = outcomeOf(post);
  return (
    <button type="button" aria-label={label} onClick={onClick} className={`relative block overflow-hidden bg-card press ${className}`}>
      {post.video && src !== null ? <ClipThumb video={post.video} src={src} /> : <HoldGlow color={post.color} />}
      <span className="absolute inset-x-0 bottom-0 flex bg-linear-to-t from-black/90 from-20% via-black/70 to-transparent px-3 pt-8 pb-2.5 text-[14px] whitespace-nowrap text-white stat">
        {gradeLabel(post.grade)}
        <span className="px-1 text-white/60">•</span>
        <span className={OUTCOME_LOOK[outcome].text}>{outcome}</span>
      </span>
    </button>
  );
}
