import type { ReactNode } from 'react';

import { useNav } from '../lib/nav';
import { useStore } from '../lib/store';
import type { Climber } from '../types';
import { Avatar } from './Avatar';
import { Button, IconButton } from './Button';

/** One person in a list, with room for a button on the right. */
export function ClimberRow({ name, detail, photo, children }: { name: string; detail: string; photo?: string; children?: ReactNode }) {
  return (
    <div className="flex min-h-11 items-center gap-2.5">
      <Avatar name={name} photo={photo} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[15px]">{name}</p>
        <p className="truncate text-[13px] text-muted">{detail}</p>
      </div>
      {children}
    </div>
  );
}

export function MessageButton({ climber }: { climber: Climber }) {
  const nav = useNav();
  return <IconButton icon="comment" label={`Message ${climber.name}`} className="-mr-1.5 text-muted" onClick={() => nav.open({ kind: 'chat', withId: climber.id })} />;
}

export function FriendButton({ climber }: { climber: Climber }) {
  const { state, dispatch } = useStore();
  const added = state.friendIds.includes(climber.id);
  return (
    <Button
      kind={added ? 'secondary' : 'primary'}
      aria-label={`${added ? 'Remove' : 'Add'} ${climber.name}`}
      onClick={() => dispatch({ type: added ? 'removeFriend' : 'addFriend', climberId: climber.id })}
    >
      {added ? 'Added' : 'Add'}
    </Button>
  );
}
