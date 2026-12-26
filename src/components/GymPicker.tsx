// Choose a gym: near you, typed by hand, or one of the samples.
import { useState } from 'react';

import { GYMS } from '../data/seed';
import { findNearbyGyms, foundGyms, type GymProblem } from '../lib/gymService';
import { distanceLabel, isObjectionable, typedGym } from '../lib/logic';
import { useAccount } from '../lib/account';
import { useStore } from '../lib/store';
import type { Gym } from '../types';
import { Button } from './Button';
import { Chip } from './Chip';
import { useDialog } from './Dialog';
import { Icon } from './Icon';

const SHORT = 5;
const PROBLEMS: Record<GymProblem, string> = {
  declined: 'Location is off for Topout. Type your gym’s name instead, or allow location in your settings and try again.',
  'no-position': 'Couldn’t work out where you are. Try again, or type your gym’s name.',
  'no-answer': 'The gym map isn’t answering right now. Try again in a minute, or type your gym’s name.',
};
const miles = /-(US|GB|LR|MM)$/i.test(navigator.language);

export function GymPicker({ selected, onSelect }: { selected: string; onSelect: (gymId: string) => void }) {
  const { state, dispatch } = useStore();
  const dialog = useDialog();
  const [nearby, setNearby] = useState(foundGyms);
  const [status, setStatus] = useState<GymProblem | 'searching' | null>(null);
  const [text, setText] = useState('');
  const [showAll, setShowAll] = useState(false);

  const typed = typedGym(text);
  const wanted = typed.name.toLowerCase();
  const matches = <T extends Gym>(gyms: T[]) => gyms.filter((g) => g.name.toLowerCase().includes(wanted));
  const near = matches(nearby ?? []);
  const shown = showAll || wanted ? near : near.slice(0, SHORT);
  // ones you picked before, unless they're already in the list above
  const yours = matches(state.gyms.filter((g) => !shown.some((n) => n.id === g.id)));
  const samples = useAccount().mode === 'demo' ? matches(GYMS) : [];
  const known = [...near, ...yours, ...samples].some((g) => g.name.toLowerCase() === wanted);

  const search = async () => {
    setStatus('searching');
    const result = await findNearbyGyms();
    if ('problem' in result) return setStatus(result.problem);
    setNearby(result.gyms);
    setStatus(null);
  };

  const pick = ({ id, name }: Gym) => {
    dispatch({ type: 'addGym', gym: { id, name } });
    onSelect(id);
  };

  const pickTyped = () => {
    if (isObjectionable(typed.name)) {
      return dialog({ title: 'Check your wording', message: "That doesn't fit the community rules.", choices: [{ label: 'Edit' }] });
    }
    pick(typed);
    setText('');
  };

  return (
    <div className="flex flex-col gap-3">
      {nearby === null && (
        <>
          <Button icon="pin" disabled={status === 'searching'} onClick={() => void search()}>
            {status === 'searching' ? 'Finding gyms…' : 'Share Location to Find Nearby Gyms'}
          </Button>
          <p role="status" className="text-[13px] text-muted">
            {status && status !== 'searching' ? PROBLEMS[status] : 'OpenStreetMap gets your approximate location, once. Topout doesn’t keep it.'}
          </p>
        </>
      )}

      <label className="flex min-h-11 items-center gap-2 rounded-xl bg-raised px-3 text-muted">
        <Icon name="search" size={18} />
        <input
          type="search"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Search or type your gym"
          aria-label="Search gyms"
          maxLength={40}
          autoCorrect="off"
          className="min-w-0 flex-1 bg-transparent text-base text-chalk outline-none"
        />
      </label>
      {typed.name.length > 1 && !known && (
        <Button icon="climb" onClick={pickTyped}>
          Use “{typed.name}” as my gym
        </Button>
      )}

      {yours.length > 0 && (
        <section aria-label="Your gyms" className="flex flex-col">
          <h3 className="text-[13px] font-semibold text-muted">Your gyms</h3>
          {yours.map((g) => (
            <GymRow key={g.id} name={g.name} on={g.id === selected} onClick={() => pick(g)} />
          ))}
        </section>
      )}

      {nearby !== null && (
        <section aria-label="Nearby gyms" className="flex flex-col">
          <h3 className="text-[13px] font-semibold text-muted">Near you</h3>
          {nearby.length === 0 && <p className="py-2 text-[15px]">No climbing gyms on the map within {miles ? '25 miles' : '40 km'}. Type yours above.</p>}
          {shown.map((g) => (
            <GymRow key={g.id} name={g.name} detail={distanceLabel(g.km, miles)} on={g.id === selected} onClick={() => pick(g)} />
          ))}
          {near.length > shown.length && (
            <button type="button" onClick={() => setShowAll(true)} className="min-h-11 text-left text-[14px] font-semibold text-accent active:opacity-70">
              Show all {near.length}
            </button>
          )}
          {/* the map's license asks for this credit */}
          <p className="text-[12px] text-muted">Gyms © OpenStreetMap contributors</p>
        </section>
      )}

      {samples.length > 0 && (
        <section aria-label="Sample gyms" className="flex flex-col gap-2">
          <h3 className="text-[13px] font-semibold text-muted">Sample gyms, made up for the prototype</h3>
          <div className="flex flex-wrap gap-2">
            {samples.map((g) => (
              <Chip key={g.id} label={g.name} selected={g.id === selected} onClick={() => onSelect(g.id)} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function GymRow({ name, detail, on, onClick }: { name: string; detail?: string; on: boolean; onClick: () => void }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick} className="flex min-h-12 items-center gap-2.5 text-left active:opacity-70">
      <Icon name={on ? 'check' : 'pin'} size={18} className={on ? 'text-accent' : 'text-muted'} />
      <span className={`min-w-0 flex-1 truncate text-[15px] ${on ? 'font-bold' : ''}`}>{name}</span>
      {detail && <span className="text-[13px] text-muted tabular-nums">{detail}</span>}
    </button>
  );
}
