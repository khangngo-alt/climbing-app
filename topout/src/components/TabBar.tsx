import { useNav, type Tab } from '../lib/nav';
import { useStore } from '../lib/store';
import { Icon, type IconName } from './Icon';

const TABS: { id: Tab; label: string; icon: IconName }[] = [
  { id: 'feed', label: 'Feed', icon: 'feed' },
  { id: 'gym', label: 'Gym', icon: 'gym' },
  { id: 'climb', label: 'Climb', icon: 'climb' },
  { id: 'log', label: 'Log', icon: 'log' },
  { id: 'me', label: 'Me', icon: 'me' },
];

export function TabBar() {
  const { tab, goTo } = useNav();
  const { state } = useStore();
  return (
    <nav role="tablist" className="flex border-t border-line pt-1.5 pb-[max(env(safe-area-inset-bottom),8px)]">
      {TABS.map((t) => {
        const selected = t.id === tab;
        const live = t.id === 'climb' && state.activeSessionId;
        return (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={selected}
            aria-label={`${t.label} tab`}
            onClick={() => goTo(t.id)}
            className={`flex min-h-12 flex-1 flex-col items-center justify-end gap-0.5 text-[11px] font-semibold ${
              selected ? 'text-accent' : 'text-muted'
            }`}
          >
            {t.id === 'climb' ? (
              <span className={`flex h-8 w-11 items-center justify-center rounded-xl text-on-accent ${live ? 'bg-send' : 'bg-accent'}`}>
                <Icon name={t.icon} />
              </span>
            ) : (
              <Icon name={t.icon} />
            )}
            {t.label}
          </button>
        );
      })}
    </nav>
  );
}
