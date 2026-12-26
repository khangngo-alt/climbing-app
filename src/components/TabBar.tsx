import type { ReactNode } from 'react';

import { useNav, type Tab } from '../lib/nav';
import { useStore } from '../lib/store';
import { Icon } from './Icon';

/** Three slots: feed, the + that opens the camera, and you. Icons only; screen readers get the names. */
export function TabBar() {
  const { state } = useStore();
  const { open, goTo } = useNav();
  return (
    // taps beside the pill go through to the page
    <nav className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex justify-center bg-linear-to-t from-canvas to-transparent pt-8 keyboard:hidden pb-[max(var(--safe-bottom),16px)]">
      <div
        role="tablist"
        aria-label="Main"
        className="pointer-events-auto flex rounded-full border border-white/10 bg-raised/90 px-2 py-1 shadow-xl shadow-black/50 backdrop-blur-xl"
      >
      <Slot id="feed" label="Feed tab" onClick={() => goTo('feed')}>
        <Icon name="feed" />
      </Slot>
      <Slot id="climb" label="New climb" onClick={() => open({ kind: 'capture' })}>
        {/* green while a session is running */}
        <span
          className={`flex h-8 w-12 items-center justify-center rounded-xl text-on-accent ${
            state.activeSessionId ? 'bg-send' : 'bg-accent'
          }`}
        >
          <Icon name="climb" />
        </span>
      </Slot>
      <Slot id="me" label="Me tab" onClick={() => goTo('me')}>
        <Icon name="me" filled />
      </Slot>
      </div>
    </nav>
  );
}

function Slot({ id, label, onClick, children }: { id: Tab; label: string; onClick: () => void; children: ReactNode }) {
  const { tab } = useNav();
  const selected = tab === id;
  return (
    <button
      type="button"
      role="tab"
      aria-selected={selected}
      aria-label={label}
      onClick={onClick}
      className={`flex min-h-12 w-20 items-center justify-center active:opacity-70 ${
        selected ? 'text-accent' : 'text-chalk/75'
      }`}
    >
      {children}
    </button>
  );
}
