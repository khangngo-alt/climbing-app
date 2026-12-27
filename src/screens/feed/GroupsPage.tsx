// The Groups tab: this week's leaderboard, then ways to find people and groups.
import type { ReactNode } from 'react';

import { Avatar } from '../../components/Avatar';
import { Button } from '../../components/Button';
import { Card } from '../../components/Card';
import { Icon } from '../../components/Icon';
import { useClimbers } from '../../hooks/useClimbers';
import { useGymName } from '../../hooks/useGymName';
import { useNow } from '../../hooks/useNow';
import { leaderboard, ME, plural, weeklyShared } from '../../lib/logic';
import { useNav, type SheetName } from '../../lib/nav';
import { useStore } from '../../lib/store';
import { GroupRow } from './GroupSheets';

const firstName = (name: string) => name.split(' ')[0];

export function GroupsPage() {
  const gymName = useGymName();
  const { state } = useStore();
  const nav = useNav();
  const openSheet = (name: SheetName) => nav.open({ kind: 'sheet', name });
  const { climbers: everyone, publicGroups } = useClimbers();
  const climbers = everyone.filter((c) => !state.blockedIds.includes(c.id));
  const [first, second, ...rest] = climbers.map((c) => firstName(c.name));
  const social = !first
    ? 'Invite your friends to Topout'
    : !second
      ? `${first} is on Topout`
      : rest.length === 0
        ? `${first} and ${second} are on Topout`
        : `${first}, ${second} and ${plural(rest.length, 'other')} are on Topout`;

  return (
    <>
      <Leaderboard />
      <div className="grid grid-cols-2 gap-3">
        <FindCard
          top={
            climbers.length === 0 ? (
              <TileIcon name="me" />
            ) : (
              climbers.slice(0, 3).map((c) => (
                <span key={c.id} className="-mr-2.5 rounded-full ring-3 ring-card">
                  <Avatar name={c.name} photo={c.photo} />
                </span>
              ))
            )
          }
          title="With Your Friends"
          detail={social}
          onOpen={() => openSheet('friends')}
          action="Create a Group"
          onAction={() => openSheet('createGroup')}
        >
          <button type="button" onClick={() => openSheet('joinGroup')} className="min-h-11 text-[13px] font-semibold active:opacity-70">
            Join with a code
          </button>
        </FindCard>
        <FindCard
          top={
            publicGroups.length === 0 ? (
              <TileIcon name="search" />
            ) : (
              <>
                <span className="truncate rounded-lg bg-raised px-2 py-1 text-[13px] text-muted">{publicGroups[0].name}</span>
                {publicGroups.length > 1 && <span className="shrink-0 rounded-lg bg-raised px-2 py-1 text-[13px] text-muted">+{publicGroups.length - 1}</span>}
              </>
            )
          }
          title="Meet New People"
          detail={`Climbers and groups at ${state.profile!.gymId ? gymName(state.profile!.gymId) : 'your gym'}`}
          onOpen={() => openSheet('people')}
          action="Find a Group"
          onAction={() => openSheet('findGroups')}
        >
          <p className="flex min-h-11 items-center justify-center text-[13px] text-muted">
            {publicGroups.length === 0 ? 'No public groups yet' : plural(publicGroups.length, 'public group')}
          </p>
        </FindCard>
      </div>

      {state.groups.length > 0 && (
        <Card>
          <h2 className="text-[17px] font-bold">Your groups</h2>
          {state.groups.map((g) => (
            <GroupRow key={g.id} group={g} />
          ))}
        </Card>
      )}
    </>
  );
}

function Leaderboard() {
  const { state, cloud } = useStore();
  const { climbers, find, nameOf: climberName } = useClimbers();
  const now = useNow();
  // everyone has to be counted the same way, and all you can see of others is what they shared
  const rows = leaderboard(state, climbers, now, 5, cloud ? weeklyShared(state.posts, now) : undefined);
  const most = Math.max(1, ...rows.map((r) => r.climbs));

  return (
    <Card>
      <h2 className="text-[17px] font-bold">Most climbs this week</h2>
      <ol className="flex flex-col gap-3">
        {rows.map((row, i) => {
          const mine = row.id === ME;
          const name = mine ? state.profile!.name : climberName(row.id);
          return (
            <li key={row.id} aria-label={`${row.rank}. ${mine ? 'You' : name}: ${plural(row.climbs, 'climb')}`} className="flex items-center gap-2.5">
              <span className={`w-5 text-center text-[15px] stat ${row.rank === 1 ? 'text-accent' : 'text-muted'}`}>{row.rank}</span>
              <Avatar name={name} photo={mine ? state.profile!.photo : find(row.id)?.photo} size={32} />
              <div className="min-w-0 flex-1">
                <div className="flex justify-between gap-2 text-[15px]">
                  <span className={`truncate ${mine ? 'font-bold' : ''}`}>{mine ? 'You' : name}</span>
                  <span className="stat">{row.climbs}</span>
                </div>
                <div className="mt-1 h-2 overflow-hidden rounded-full bg-raised">
                  <div
                    className={`h-full origin-left animate-grow rounded-full motion-reduce:animate-none ${mine ? 'bg-accent' : 'bg-chalk/45'}`}
                    style={{ width: `${(row.climbs / most) * 100}%`, animationDelay: `${i * 80}ms` }}
                  />
                </div>
              </div>
            </li>
          );
        })}
      </ol>
      <p className="text-[13px] text-muted">
        {rows.length === 1 ? 'Add friends to compare your week.' : cloud ? 'Counts climbs people have shared. Resets on Monday.' : 'Resets on Monday. Your count is real; other climbers are sample data.'}
      </p>
    </Card>
  );
}

/** Half the page's width: the words open a list of people, the button is about groups, and one more line goes below. */
function FindCard({
  top,
  title,
  detail,
  onOpen,
  action,
  onAction,
  children,
}: {
  top: ReactNode;
  title: string;
  detail: string;
  onOpen: () => void;
  action: string;
  onAction: () => void;
  children: ReactNode;
}) {
  return (
    <div className="flex min-w-0 flex-col rounded-2xl border border-line bg-card p-3.5 pb-1">
      <button type="button" onClick={onOpen} className="flex flex-1 flex-col items-start gap-1 pb-3.5 text-left active:opacity-70">
        <span className="mb-1.5 flex h-9 max-w-full items-center gap-1.5">{top}</span>
        <span className="text-[15px] leading-snug font-bold">{title}</span>
        <span className="text-[13px] leading-snug text-muted">{detail}</span>
      </button>
      <Button kind="primary" onClick={onAction} className="rounded-full! px-1! max-[360px]:text-[13px]">
        {action}
      </Button>
      {children}
    </div>
  );
}

function TileIcon({ name }: { name: 'me' | 'search' }) {
  return (
    <span className="flex size-9 items-center justify-center rounded-full bg-raised text-accent">
      <Icon name={name} size={18} />
    </span>
  );
}
