// Making, finding and joining groups. Everything stays on this phone until there's a server.
import { useState, type FormEvent } from 'react';

import { Avatar } from '../../components/Avatar';
import { Button } from '../../components/Button';
import { Chip } from '../../components/Chip';
import { ClimberRow, FriendButton } from '../../components/ClimberRow';
import { useDialog } from '../../components/Dialog';
import { Sheet } from '../../components/Sheet';
import { CLIMBERS, PUBLIC_GROUPS } from '../../data/seed';
import { useGymName } from '../../hooks/useGymName';
import { useShare } from '../../hooks/useShare';
import { cleanCode, CODE_LENGTH, isObjectionable, makeCode, makeId, plural } from '../../lib/logic';
import { useNav } from '../../lib/nav';
import { useStore } from '../../lib/store';
import type { Group } from '../../types';

/** A group in a list: opens it if you're in it, offers to join if you aren't. */
export function GroupRow({ group }: { group: Group }) {
  const { state, dispatch } = useStore();
  const nav = useNav();
  const joined = state.groups.some((g) => g.id === group.id);
  return (
    <div className="flex min-h-11 items-center gap-2.5">
      <Avatar name={group.name} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[15px]">{group.name}</p>
        <p className="truncate text-[13px] text-muted">
          {useGymName()(group.gymId)} · {plural(group.memberIds.length + (joined ? 1 : 0), 'member')}
        </p>
      </div>
      {joined ? (
        <Button aria-label={`Open ${group.name}`} onClick={() => nav.open({ kind: 'group', groupId: group.id })}>
          Open
        </Button>
      ) : (
        <Button kind="primary" aria-label={`Join ${group.name}`} onClick={() => dispatch({ type: 'joinGroup', group })}>
          Join
        </Button>
      )}
    </div>
  );
}

export function FindGroupsSheet() {
  const nav = useNav();
  return (
    <Sheet title="Find a Group" onClose={nav.close}>
      {PUBLIC_GROUPS.map((g) => (
        <GroupRow key={g.id} group={g} />
      ))}
      <p className="text-[13px] text-muted">These groups are sample data until the app has accounts.</p>
    </Sheet>
  );
}

export function CreateGroupSheet() {
  const { state, dispatch } = useStore();
  const nav = useNav();
  const dialog = useDialog();
  const [name, setName] = useState('');
  const [memberIds, setMemberIds] = useState<string[]>([]);
  const friends = CLIMBERS.filter((c) => state.friendIds.includes(c.id));
  const trimmed = name.trim();

  const create = (event: FormEvent) => {
    event.preventDefault();
    if (!trimmed) return;
    if (isObjectionable(trimmed)) return dialog({ title: 'Pick a different name', choices: [{ label: 'OK' }] });
    const group: Group = { id: makeId(), name: trimmed, gymId: state.profile!.gymId, code: makeCode(), memberIds, mine: true };
    dispatch({ type: 'joinGroup', group });
    nav.open({ kind: 'group', groupId: group.id });
  };

  return (
    <Sheet title="Create a Group" onClose={nav.close}>
      <form onSubmit={create} className="flex flex-col gap-3.5">
        <input
          className="min-h-11 rounded-xl bg-raised px-3 text-base"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Tuesday Crushers"
          maxLength={30}
          aria-label="Group name"
        />
        {friends.length > 0 && (
          <>
            <h2 className="text-[15px] font-bold">Add friends</h2>
            <div className="flex flex-wrap gap-2">
              {friends.map((c) => (
                <Chip
                  key={c.id}
                  label={c.name}
                  selected={memberIds.includes(c.id)}
                  onClick={() => setMemberIds(memberIds.includes(c.id) ? memberIds.filter((id) => id !== c.id) : [...memberIds, c.id])}
                />
              ))}
            </div>
          </>
        )}
        <Button type="submit" kind="primary" disabled={!trimmed}>
          Create group
        </Button>
      </form>
      <Button kind="ghost" onClick={() => nav.open({ kind: 'sheet', name: 'joinGroup' })}>
        Join with a code instead
      </Button>
    </Sheet>
  );
}

export function JoinGroupSheet() {
  const { state, dispatch } = useStore();
  const nav = useNav();
  const [code, setCode] = useState('');
  const [missing, setMissing] = useState(false);

  const join = (event: FormEvent) => {
    event.preventDefault();
    const group = [...state.groups, ...PUBLIC_GROUPS].find((g) => g.code === code);
    if (!group) return setMissing(true);
    dispatch({ type: 'joinGroup', group });
    nav.open({ kind: 'group', groupId: group.id });
  };

  return (
    <Sheet title="Join with a code" onClose={nav.close}>
      <form onSubmit={join} className="flex flex-col gap-3.5">
        <input
          className="min-h-14 rounded-xl bg-raised px-3 text-center text-[26px] font-extrabold tracking-[0.3em] uppercase"
          value={code}
          onChange={(e) => {
            setCode(cleanCode(e.target.value));
            setMissing(false);
          }}
          placeholder="ABC234"
          aria-label="Invite code"
          aria-describedby="code-help"
          autoCapitalize="characters"
          autoCorrect="off"
          autoComplete="off"
        />
        <p id="code-help" role="status" className={`text-[13px] ${missing ? 'text-danger' : 'text-muted'}`}>
          {missing
            ? 'No group on this phone has that code. Codes from other phones will work once the app has accounts.'
            : 'Until the app has accounts, codes only work for sample groups. Try CRUX42.'}
        </p>
        <Button type="submit" kind="primary" disabled={code.length < CODE_LENGTH}>
          Join group
        </Button>
      </form>
    </Sheet>
  );
}

export function GroupSheet({ groupId }: { groupId: string }) {
  const { state, dispatch } = useStore();
  const nav = useNav();
  const dialog = useDialog();
  const share = useShare();
  const group = state.groups.find((g) => g.id === groupId);
  if (!group) return null;
  const members = CLIMBERS.filter((c) => group.memberIds.includes(c.id) && !state.blockedIds.includes(c.id));

  const leave = () =>
    dialog({
      title: `Leave ${group.name}?`,
      message: group.mine ? 'You made this group, so leaving deletes it.' : undefined,
      choices: [
        {
          label: 'Leave group',
          kind: 'danger',
          onClick: () => {
            nav.close();
            dispatch({ type: 'leaveGroup', groupId });
          },
        },
        { label: 'Cancel' },
      ],
    });

  return (
    <Sheet title={group.name} onClose={nav.close}>
      <div className="flex items-center gap-3 rounded-2xl bg-raised p-3.5">
        <div className="flex-1">
          <p className="text-[13px] text-muted">Invite code</p>
          <p className="text-[22px] font-extrabold tracking-[0.2em] select-text">{group.code}</p>
        </div>
        <Button kind="primary" onClick={() => share(`Join ${group.name} on Topout with the code ${group.code}.`)}>
          Share code
        </Button>
      </div>
      <h2 className="text-[17px] font-bold">Members</h2>
      <ClimberRow name={`${state.profile!.name} (you)`} detail={`@${state.profile!.username}`} />
      {members.map((c) => (
        <ClimberRow key={c.id} name={c.name} detail={`@${c.username}`}>
          <FriendButton climber={c} />
        </ClimberRow>
      ))}
      <Button kind="danger" onClick={leave}>
        Leave group
      </Button>
    </Sheet>
  );
}
