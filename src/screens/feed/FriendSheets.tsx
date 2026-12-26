// Finding people: your friends list, and climbers at your gym.
import { useState } from 'react';

import { Button } from '../../components/Button';
import { ClimberRow, FriendButton } from '../../components/ClimberRow';
import { Sheet } from '../../components/Sheet';
import { CLIMBERS, PUBLIC_GROUPS } from '../../data/seed';
import { useGymName } from '../../hooks/useGymName';
import { useShare } from '../../hooks/useShare';
import { gradeLabel, plural } from '../../lib/logic';
import { useNav } from '../../lib/nav';
import { useStore } from '../../lib/store';
import { GroupRow } from './GroupSheets';

export function FriendsSheet() {
  const gymName = useGymName();
  const { state } = useStore();
  const nav = useNav();
  const share = useShare();
  const [text, setText] = useState('');
  // sorted once, so people don't jump around as you add them
  const [everyone] = useState(() => [
    ...CLIMBERS.filter((c) => state.friendIds.includes(c.id)),
    ...CLIMBERS.filter((c) => !state.friendIds.includes(c.id)),
  ]);
  const wanted = text.trim().toLowerCase().replace(/^@/, '');
  const shown = everyone.filter(
    (c) => !state.blockedIds.includes(c.id) && (c.name.toLowerCase().includes(wanted) || c.username.includes(wanted)),
  );

  return (
    <Sheet
      title="Friends"
      onClose={nav.close}
      footer={
        <Button kind="primary" onClick={() => share(`Climb with me on Topout. I'm @${state.profile!.username}.`)}>
          Invite someone
        </Button>
      }
    >
      <input
        type="search"
        className="min-h-11 shrink-0 rounded-xl bg-raised px-3 text-base"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Name or @username"
        aria-label="Search climbers"
        autoCapitalize="none"
        autoCorrect="off"
      />
      {shown.length === 0 && <p className="text-[15px] text-muted">No climbers match “{text.trim()}”.</p>}
      {shown.map((c) => (
        <ClimberRow key={c.id} name={c.name} detail={`@${c.username} · ${gymName(c.gymId)}`}>
          <FriendButton climber={c} />
        </ClimberRow>
      ))}
      <p className="text-[13px] text-muted">These climbers are sample data until the app has accounts.</p>
    </Sheet>
  );
}

export function PeopleSheet() {
  const gymName = useGymName();
  const { state } = useStore();
  const nav = useNav();
  const { gymId } = state.profile!;
  // new faces first; sorted once, so people don't jump around as you add them
  const [locals] = useState(() =>
    CLIMBERS.filter((c) => c.gymId === gymId).sort((a, b) => Number(state.friendIds.includes(a.id)) - Number(state.friendIds.includes(b.id))),
  );
  const groups = PUBLIC_GROUPS.filter((g) => g.gymId === gymId);

  return (
    <Sheet title="Meet New People" onClose={nav.close}>
      <h2 className="text-[17px] font-bold">Climbers at {gymName(gymId)}</h2>
      {locals
        .filter((c) => !state.blockedIds.includes(c.id))
        .map((c) => (
          <ClimberRow key={c.id} name={c.name} detail={`${plural(c.weekSessions, 'session')} this week · hardest ${gradeLabel(c.hardest)}`}>
            <FriendButton climber={c} />
          </ClimberRow>
        ))}
      {locals.length === 0 && <p className="text-[15px] text-muted">Nobody else here yet. Invite the people you climb with.</p>}
      {groups.length > 0 && <h2 className="pt-1 text-[17px] font-bold">Public groups here</h2>}
      {groups.map((g) => (
        <GroupRow key={g.id} group={g} />
      ))}
      {locals.length > 0 && <p className="text-[13px] text-muted">Climbers and groups here are sample data until the app has accounts.</p>}
    </Sheet>
  );
}
