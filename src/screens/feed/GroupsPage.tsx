// The Groups tab: this week's leaderboard, then ways to find people and groups.
import type { ReactNode } from 'react';

import { Avatar } from '../../components/Avatar';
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
  const { climbers: everyone } = useClimbers();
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
        <Tile onClick={() => openSheet('friends')}>
          {climbers.length === 0 && <TileIcon name="me" />}
          <span className="flex">
            {climbers.slice(0, 3).map((c) => (
              <span key={c.id} className="-mr-2.5 rounded-full ring-3 ring-card">
                <Avatar name={c.name} photo={c.photo} />
              </span>
            ))}
          </span>
          <span className="text-[15px] leading-snug font-bold">{social}</span>
        </Tile>
        <Tile onClick={() => openSheet('people')}>
          <TileIcon name="me" />
          <span className="text-[15px] leading-snug font-bold">Meet New People</span>
          <span className="text-[13px] text-muted">{state.profile!.gymId ? `Climbers and groups at ${gymName(state.profile!.gymId)}` : 'Climbers and groups at your gym'}</span>
        </Tile>

        <div className="flex flex-col rounded-2xl bg-card">
          <button
            type="button"
            onClick={() => openSheet('createGroup')}
            className="flex flex-1 flex-col items-start gap-2.5 rounded-t-2xl p-3.5 pb-2 text-left active:opacity-70"
          >
            <TileIcon name="climb" />
            <span className="text-[15px] font-bold">Create a Group</span>
          </button>
          <button
            type="button"
            onClick={() => openSheet('joinGroup')}
            className="min-h-11 rounded-b-2xl px-3.5 pb-1 text-left text-[13px] font-semibold text-accent active:opacity-70"
          >
            Join with a code
          </button>
        </div>
        <Tile onClick={() => openSheet('findGroups')}>
          <TileIcon name="search" />
          <span className="text-[15px] font-bold">Find a Group</span>
          <span className="text-[13px] text-muted">Browse public climbing groups</span>
        </Tile>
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
              <span className={`w-5 text-center text-[15px] font-extrabold tabular-nums ${row.rank === 1 ? 'text-accent' : 'text-muted'}`}>{row.rank}</span>
              <Avatar name={name} photo={mine ? state.profile!.photo : find(row.id)?.photo} size={32} />
              <div className="min-w-0 flex-1">
                <div className="flex justify-between gap-2 text-[15px]">
                  <span className={`truncate ${mine ? 'font-bold' : ''}`}>{mine ? 'You' : name}</span>
                  <span className="font-bold tabular-nums">{row.climbs}</span>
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

function Tile({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} className="flex min-h-32 flex-col items-start gap-2 rounded-2xl bg-card p-3.5 text-left active:opacity-70">
      {children}
    </button>
  );
}

function TileIcon({ name }: { name: 'me' | 'climb' | 'search' }) {
  return (
    <span className="flex size-9 items-center justify-center rounded-full bg-raised text-accent">
      <Icon name={name} size={18} />
    </span>
  );
}
