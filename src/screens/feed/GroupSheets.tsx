// Making, finding and joining groups. In the demo everything stays on this phone.
import { useState, type FormEvent } from 'react';

import { Avatar } from '../../components/Avatar';
import { Button } from '../../components/Button';
import { Chip } from '../../components/Chip';
import { ClimberRow, FriendButton, MessageButton } from '../../components/ClimberRow';
import { useDialog } from '../../components/Dialog';
import { Sheet } from '../../components/Sheet';
import { useClimbers } from '../../hooks/useClimbers';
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
  const gymName = useGymName();
  const joined = state.groups.some((g) => g.id === group.id);
  return (
    <div className="flex min-h-11 items-center gap-2.5">
      <Avatar name={group.name} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[15px]">{group.name}</p>
        <p className="truncate text-[13px] text-muted">
          {group.gymId && `${gymName(group.gymId)} · `}
          {plural(group.memberIds.length + (joined ? 1 : 0), 'member')}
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
  const { cloud } = useStore();
  const { publicGroups } = useClimbers();
  return (
    <Sheet title="Find a Group" onClose={nav.close}>
      {publicGroups.map((g) => (
        <GroupRow key={g.id} group={g} />
      ))}
      {publicGroups.length === 0 && <p className="text-[15px] text-muted">No public groups yet. Create the first one.</p>}
      {!cloud && <p className="text-[13px] text-muted">These groups are sample data for the demo.</p>}
    </Sheet>
  );
}

export function CreateGroupSheet() {
  const { state, dispatch, cloud } = useStore();
  const { climbers } = useClimbers();
  const nav = useNav();
  const dialog = useDialog();
  const [isPublic, setIsPublic] = useState(false);
  const [name, setName] = useState('');
  const [memberIds, setMemberIds] = useState<string[]>([]);
  const friends = climbers.filter((c) => state.friendIds.includes(c.id));
  const trimmed = name.trim();

  const create = (event: FormEvent) => {
    event.preventDefault();
    if (!trimmed) return;
    if (isObjectionable(trimmed)) return dialog({ title: 'Pick a different name', choices: [{ label: 'OK' }] });
    const group: Group = { id: makeId(), name: trimmed, gymId: state.profile!.gymId, code: makeCode(), memberIds, mine: true, ...(cloud && { isPublic }) };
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
        {cloud && (
          <div>
            <Chip label={isPublic ? 'Anyone can join ✓' : 'Anyone can join'} selected={isPublic} onClick={() => setIsPublic(!isPublic)} />
            <p className="pt-1.5 text-[13px] text-muted">{isPublic ? 'Shown under Find a Group.' : 'Only people with the code can join.'}</p>
          </div>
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
  const { state, dispatch, cloud } = useStore();
  const { publicGroups } = useClimbers();
  const nav = useNav();
  const [code, setCode] = useState('');
  const [problem, setProblem] = useState<'missing' | 'offline' | null>(null);
  const [busy, setBusy] = useState(false);

  const join = async (event: FormEvent) => {
    event.preventDefault();
    const group = [...state.groups, ...publicGroups].find((g) => g.code === code);
    if (!group && cloud) {
      setBusy(true);
      const found = await cloud.joinGroup(code).catch(() => undefined);
      setBusy(false);
      if (!found) return setProblem(found === null ? 'missing' : 'offline');
      return nav.open({ kind: 'group', groupId: found });
    }
    if (!group) return setProblem('missing');
    dispatch({ type: 'joinGroup', group });
    nav.open({ kind: 'group', groupId: group.id });
  };

  return (
    <Sheet title="Join with a code" onClose={nav.close}>
      <form onSubmit={(e) => void join(e)} className="flex flex-col gap-3.5">
        <input
          className="min-h-14 rounded-xl bg-raised px-3 text-center text-[26px] font-extrabold tracking-[0.3em] uppercase"
          value={code}
          onChange={(e) => {
            setCode(cleanCode(e.target.value));
            setProblem(null);
          }}
          placeholder="ABC234"
          aria-label="Invite code"
          aria-describedby="code-help"
          autoCapitalize="characters"
          autoCorrect="off"
          autoComplete="off"
        />
        <p id="code-help" role="status" className={`text-[13px] ${problem ? 'text-danger' : 'text-muted'}`}>
          {problem === 'offline'
            ? 'Couldn’t reach Topout. Check your connection, then try again.'
            : cloud
              ? problem
                ? 'No group has that code. Check it with whoever sent it.'
                : 'Ask someone in the group for its code.'
              : problem
                ? 'No group on this phone has that code. Codes from other people need an account.'
                : 'In the demo, codes only work for sample groups. Try CRUX42.'}
        </p>
        <Button type="submit" kind="primary" disabled={busy || code.length < CODE_LENGTH}>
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
  const { climbers } = useClimbers();
  const group = state.groups.find((g) => g.id === groupId);
  if (!group) return null;
  const members = climbers.filter((c) => group.memberIds.includes(c.id) && !state.blockedIds.includes(c.id));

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
        <ClimberRow key={c.id} name={c.name} photo={c.photo} detail={`@${c.username}`}>
          <MessageButton climber={c} />
          <FriendButton climber={c} />
        </ClimberRow>
      ))}
      <Button kind="danger" onClick={leave}>
        Leave group
      </Button>
    </Sheet>
  );
}
