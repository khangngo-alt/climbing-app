import { useState } from 'react';

import { Button } from '../../components/Button';
import { ClimberRow } from '../../components/ClimberRow';
import { Sheet } from '../../components/Sheet';
import { usePeopleSearch } from '../../hooks/usePeopleSearch';
import { useSendMessage } from '../../hooks/useSendMessage';
import { chatList, MAX_MESSAGE, mayWrite } from '../../lib/logic';
import { useNav } from '../../lib/nav';
import { useStore } from '../../lib/store';

/** Send a post to people, from its Share button. */
export function SendClimbSheet({ postId }: { postId: string }) {
  const { state, cloud } = useStore();
  const nav = useNav();
  const send = useSendMessage();
  const { input, note, shown } = usePeopleSearch(chatList(state).filter((c) => !c.request).map((c) => c.withId));
  const [text, setText] = useState('');
  const [sentTo, setSentTo] = useState<string[]>([]);

  return (
    <Sheet
      title="Send to…"
      onClose={nav.close}
      footer={
        <input
          className="min-h-11 rounded-xl bg-raised px-3 text-base"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Add a message (optional)"
          aria-label="Add a message"
          maxLength={MAX_MESSAGE}
        />
      }
    >
      {input}
      {note}
      {shown.map((c) => {
        const sent = sentTo.includes(c.id);
        const waiting = !sent && cloud !== null && !mayWrite(state, c.id);
        return (
          <ClimberRow key={c.id} name={c.name} photo={c.photo} detail={waiting ? 'Hasn’t accepted your message yet' : `@${c.username}`}>
            <Button
              kind={sent ? 'secondary' : 'primary'}
              disabled={sent || waiting}
              aria-label={sent ? `Sent to ${c.name}` : `Send to ${c.name}`}
              onClick={() => send(c.id, text, postId) && setSentTo([...sentTo, c.id])}
            >
              {sent ? 'Sent' : 'Send'}
            </Button>
          </ClimberRow>
        );
      })}
      {!cloud && <p className="text-[13px] text-muted">This is the demo: sample climbers can’t answer.</p>}
    </Sheet>
  );
}
