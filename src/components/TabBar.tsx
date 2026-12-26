import type { ReactNode } from 'react';

import { useNav, type Tab } from '../lib/nav';
import { useStore } from '../lib/store';
import { Icon } from './Icon';

/** Three slots: feed, the main Climb button, and you. Icons only; screen readers get the names. */
export function TabBar() {
  const { state } = useStore();
  return (
    <nav
      role="tablist"
      aria-label="Main"
      className="flex border-t border-line pt-1 pb-[max(env(safe-area-inset-bottom),4px)]"
    >
      <Slot id="feed" label="Feed">
        <Icon name="feed" />
      </Slot>
      <Slot id="climb" label="Climb">
        {/* green while a session is running */}
        <span
          className={`flex h-8 w-12 items-center justify-center rounded-xl text-on-accent ${
            state.activeSessionId ? 'bg-send' : 'bg-accent'
          }`}
        >
          <Icon name="climb" />
        </span>
      </Slot>
      <Slot id="me" label="Me">
        <Icon name="me" filled />
      </Slot>
    </nav>
  );
}

function Slot({ id, label, children }: { id: Tab; label: string; children: ReactNode }) {
  const { tab, goTo } = useNav();
  const selected = tab === id;
  return (
    <button
      type="button"
      role="tab"
      aria-selected={selected}
      aria-label={`${label} tab`}
      onClick={() => goTo(id)}
      className={`flex min-h-12 flex-1 items-center justify-center active:opacity-70 ${
        selected ? 'text-accent' : 'text-muted'
      }`}
    >
      {children}
    </button>
  );
}
