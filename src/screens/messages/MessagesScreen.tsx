// Your conversations, with people you don't know yet kept apart under Requests.
import { useEffect, useState } from 'react';

import { Avatar } from '../../components/Avatar';
import { Button, IconButton } from '../../components/Button';
import { ClimberRow } from '../../components/ClimberRow';
import { Icon } from '../../components/Icon';
import { OverlayScreen } from '../../components/Screen';
import { Sheet } from '../../components/Sheet';
import { Skeleton } from '../../components/Skeleton';
import { useClimbers } from '../../hooks/useClimbers';
import { useNow } from '../../hooks/useNow';
import { usePeopleSearch } from '../../hooks/usePeopleSearch';
import { chatList, timeAgo, type ChatSummary } from '../../lib/logic';
import { useNav } from '../../lib/nav';
import { useStore } from '../../lib/store';

export function MessagesScreen() {
  const { state, cloud } = useStore();
  const { nameOf, find } = useClimbers();
  const nav = useNav();
  const [page, setPage] = useState<'chats' | 'requests'>('chats');
  const [text, setText] = useState('');
  const all = chatList(state);
  const requests = all.filter((c) => c.request);
  const chats = all.filter((c) => !c.request);
  const wanted = text.trim().toLowerCase().replace(/^@/, '');
  const shown = chats.filter((c) => nameOf(c.withId).toLowerCase().includes(wanted) || find(c.withId)?.username.includes(wanted));
  const write = () => nav.open({ kind: 'sheet', name: 'newChat' });

  // once the last request is answered, there's no reason to come back here
  const none = requests.length === 0;
  useEffect(() => {
    if (none) setPage('chats');
  }, [none]);

  if (page === 'requests') {
    return (
      <OverlayScreen title="Requests" back onClose={() => setPage('chats')}>
        <p className="text-[13px] text-muted">People you haven’t added. They can’t send more until you accept.</p>
        <Chats chats={requests} />
      </OverlayScreen>
    );
  }
  return (
    <OverlayScreen title="Messages" back onClose={nav.close} action={<IconButton icon="edit" label="New message" onClick={write} />}>
      {chats.length > 0 && (
        <input
          type="search"
          className="min-h-11 shrink-0 rounded-xl bg-raised px-3 text-base"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Search"
          aria-label="Search conversations"
          autoCorrect="off"
        />
      )}
      {requests.length > 0 && (
        <button type="button" onClick={() => setPage('requests')} className="flex min-h-12 items-center rounded-2xl bg-card px-4 text-left active:opacity-70">
          <span className="flex-1 text-[15px] font-semibold">Requests ({requests.length})</span>
          <Icon name="next" size={18} className="text-muted" />
        </button>
      )}
      {chats.length > 0 ? (
        shown.length > 0 ? <Chats chats={shown} /> : <p className="py-10 text-center text-[15px] text-muted">No conversations with “{text.trim()}”.</p>
      ) : cloud?.status === 'loading' ? (
        Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className="h-14 rounded-2xl" />)
      ) : (
        <div className="flex flex-col items-center gap-3 px-6 py-14 text-center">
          <Icon name="send" size={30} className="text-muted" />
          <h2 className="text-[17px] font-bold">Swap beta with other climbers</h2>
          <p className="text-[15px] text-muted">Write to someone, or send them one of your climbs.</p>
          <Button kind="primary" onClick={write}>
            Write a message
          </Button>
        </div>
      )}
    </OverlayScreen>
  );
}

function Chats({ chats }: { chats: ChatSummary[] }) {
  const { nameOf, find } = useClimbers();
  const nav = useNav();
  const now = useNow();
  return (
    <ul className="flex flex-col">
      {chats.map(({ withId, last, unread }) => (
        <li key={withId}>
          <button type="button" onClick={() => nav.open({ kind: 'chat', withId })} className="flex min-h-17 w-full items-center gap-3 text-left active:opacity-70">
            <Avatar name={nameOf(withId)} photo={find(withId)?.photo} size={48} />
            <span className="min-w-0 flex-1">
              <span className={`block truncate text-[16px] ${unread ? 'font-bold' : 'font-semibold'}`}>{nameOf(withId)}</span>
              <span className={`flex gap-1.5 text-[14px] ${unread ? 'text-chalk' : 'text-muted'}`}>
                <span className="truncate">
                  {last.mine && 'You: '}
                  {last.text || (last.mine ? 'sent a climb' : 'Sent a climb')}
                </span>
                <span className="shrink-0 text-muted">· {timeAgo(last.at, now)}</span>
              </span>
            </span>
            {unread > 0 && (
              <span className="flex h-5.5 min-w-5.5 items-center justify-center rounded-full bg-accent px-1.5 text-[13px] font-bold text-on-accent tabular-nums">
                <span className="sr-only">Unread: </span>
                {unread}
              </span>
            )}
          </button>
        </li>
      ))}
    </ul>
  );
}

/** Choose who to write to. */
export function NewChatSheet() {
  const nav = useNav();
  const { input, note, shown } = usePeopleSearch();
  return (
    <Sheet title="New message" onClose={nav.close}>
      {input}
      {note}
      {shown.map((c) => (
        <button key={c.id} type="button" aria-label={`Message ${c.name}`} onClick={() => nav.open({ kind: 'chat', withId: c.id })} className="shrink-0 text-left active:opacity-70">
          <ClimberRow name={c.name} photo={c.photo} detail={`@${c.username}`} />
        </button>
      ))}
    </Sheet>
  );
}
