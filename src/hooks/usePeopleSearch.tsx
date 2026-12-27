import { useEffect, useEffectEvent, useState } from 'react';

import { useStore } from '../lib/store';
import { useClimbers } from './useClimbers';

/** A search box for climbers, who it found (`first`, then friends, then others) and what to say when that's nobody. */
export function usePeopleSearch(first: string[] = []) {
  const { state, dispatch, cloud } = useStore();
  const { climbers } = useClimbers();
  const [text, setText] = useState('');
  // as it was when this opened, so people don't jump around as you add them
  const [top] = useState(() => [...new Set([...first, ...state.friendIds])]);
  const rank = (id: string) => (top.includes(id) ? top.indexOf(id) : top.length);
  const everyone = [...climbers].sort((a, b) => rank(a.id) - rank(b.id));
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

  const wanted = term.toLowerCase().replace(/^@/, '');
  const shown = everyone.filter(
    (c) => !state.blockedIds.includes(c.id) && (c.name.toLowerCase().includes(wanted) || c.username.includes(wanted)),
  );

  const input = (
    <input
      type="search"
      className="min-h-11 w-full shrink-0 rounded-xl bg-raised px-3 text-base"
      value={text}
      onChange={(e) => setText(e.target.value)}
      placeholder="Name or @username"
      aria-label="Search climbers"
      autoCapitalize="none"
      autoCorrect="off"
    />
  );
  const note = shown.length === 0 && (
    <p role="status" className="text-[15px] text-muted">
      {searching
        ? 'Searching…'
        : searched?.failed && term
          ? 'Couldn’t search. Check your connection, then try again.'
          : term
            ? `No climbers match “${term}”.`
            : 'Search for climbers by name, or invite yours.'}
    </p>
  );
  return { input, note, shown };
}
