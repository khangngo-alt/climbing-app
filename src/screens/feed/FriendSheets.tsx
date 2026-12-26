// Finding people: your friends list, and climbers at your gym.
import { useEffect, useEffectEvent, useState } from 'react';

import { Button } from '../../components/Button';
import { ClimberRow, FriendButton } from '../../components/ClimberRow';
import { Sheet } from '../../components/Sheet';
import { useClimbers } from '../../hooks/useClimbers';
import { useGymName } from '../../hooks/useGymName';
import { useShare } from '../../hooks/useShare';
import { gradeLabel, plural, weekShared } from '../../lib/logic';
import { useNav } from '../../lib/nav';
import { useStore } from '../../lib/store';
import { GroupRow } from './GroupSheets';

export function FriendsSheet() {
  const gymName = useGymName();
  const { state, dispatch, cloud } = useStore();
  const { climbers } = useClimbers();
  const nav = useNav();
  const share = useShare();
  const [text, setText] = useState('');
  // as it was when this opened, so people don't jump around as you add them
  const [friendsFirst] = useState(state.friendIds);
  const everyone = [...climbers.filter((c) => friendsFirst.includes(c.id)), ...climbers.filter((c) => !friendsFirst.includes(c.id))];
  const [searched, setSearched] = useState<{ term: string; failed: boolean } | null>(null);
  const term = text.trim();

  // with an account, look beyond the people this device already knows
  const search = useEffectEvent(async (forTerm: string, wanted: () => boolean) => {
    if (!cloud) return;
    const found = await cloud.findPeople(forTerm).catch(() => null);
    if (!wanted()) return;
    if (found) dispatch({ type: 'meet', ...found });
    setSearched({ term: forTerm, failed: found === null });
  });
  useEffect(() => {
    if (!term) return;
    let current = true;
    const timer = setTimeout(() => void search(term, () => current), 350);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [term]);
  const searching = cloud !== null && term !== '' && searched?.term !== term;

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
      {shown.length === 0 && (
        <p role="status" className="text-[15px] text-muted">
          {searching
            ? 'Searching…'
            : searched?.failed && term
              ? 'Couldn’t search. Check your connection, then try again.'
              : term
                ? `No climbers match “${term}”.`
                : 'Search for climbers by name, or invite yours.'}
        </p>
      )}
      {shown.map((c) => (
        <ClimberRow key={c.id} name={c.name} photo={c.photo} detail={c.gymId ? `@${c.username} · ${gymName(c.gymId)}` : `@${c.username}`}>
          <FriendButton climber={c} />
        </ClimberRow>
      ))}
      {!cloud && <p className="text-[13px] text-muted">These climbers are sample data for the demo.</p>}
    </Sheet>
  );
}

export function PeopleSheet() {
  const gymName = useGymName();
  const { state, cloud } = useStore();
  const { climbers, publicGroups } = useClimbers();
  const nav = useNav();
  const { gymId } = state.profile!;
  // new faces first, going by when this opened, so people don't jump around as you add them
  const [knownAlready] = useState(state.friendIds);
  const locals = climbers
    .filter((c) => c.gymId === gymId && gymId !== '')
    .sort((a, b) => Number(knownAlready.includes(a.id)) - Number(knownAlready.includes(b.id)));
  const groups = publicGroups.filter((g) => g.gymId === gymId && gymId !== '');

  return (
    <Sheet title="Meet New People" onClose={nav.close}>
      <h2 className="text-[17px] font-bold">{gymId ? `Climbers at ${gymName(gymId)}` : 'Climbers at your gym'}</h2>
      {locals
        .filter((c) => !state.blockedIds.includes(c.id))
        .map((c) => (
          <ClimberRow key={c.id} name={c.name} photo={c.photo} detail={cloud ? weekShared(c) : `${plural(c.weekSessions, 'session')} this week · hardest ${gradeLabel(c.hardest)}`}>
            <FriendButton climber={c} />
          </ClimberRow>
        ))}
      {locals.length === 0 && <p className="text-[15px] text-muted">{gymId ? 'Nobody else here yet. Invite the people you climb with.' : 'Pick your home gym on the Gyms page to see who else climbs there.'}</p>}
      {groups.length > 0 && <h2 className="pt-1 text-[17px] font-bold">Public groups here</h2>}
      {groups.map((g) => (
        <GroupRow key={g.id} group={g} />
      ))}
      {!cloud && locals.length > 0 && <p className="text-[13px] text-muted">Climbers and groups here are sample data for the demo.</p>}
    </Sheet>
  );
}
