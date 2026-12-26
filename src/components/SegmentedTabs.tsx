import type { ReactNode } from 'react';

type Tabs<T extends string> = {
  label: string;
  tabs: { id: T; label: string }[];
  selected: T;
  onSelect: (id: T) => void;
  panelId?: string;
};

/** A pill-shaped toggle between a few pages. The page itself needs id={panelId}. */
export function PillTabs<T extends string>({ label, tabs, selected, onSelect, panelId = 'tab-panel' }: Tabs<T>) {
  return (
    <div role="tablist" aria-label={label} className="mx-4 flex shrink-0 rounded-full bg-raised">
      {tabs.map((t) => (
        // the button is 44px tall for easy tapping; the visible pill sits inside it
        <button
          key={t.id}
          type="button"
          role="tab"
          id={`tab-${t.id}`}
          aria-selected={t.id === selected}
          aria-controls={panelId}
          onClick={() => onSelect(t.id)}
          className="min-h-11 min-w-fit flex-1 p-1 text-sm font-semibold active:opacity-70"
        >
          <span
            className={`flex h-9 items-center justify-center rounded-full px-2.5 transition-colors motion-reduce:transition-none ${
              t.id === selected ? 'bg-chalk text-canvas' : 'text-muted'
            }`}
          >
            {t.label}
          </span>
        </button>
      ))}
    </div>
  );
}

/** A pill toggle that stays put, with the selected page scrolling underneath it. */
export function SegmentedTabs<T extends string>({ children, ...pills }: Tabs<T> & { children: ReactNode }) {
  const { selected } = pills;
  return (
    <>
      <PillTabs {...pills} />

      {/* the key makes each page open at the top instead of keeping the last one's scroll */}
      <div
        key={selected}
        role="tabpanel"
        id="tab-panel"
        aria-labelledby={`tab-${selected}`}
        className="mt-3 min-h-0 flex-1 overflow-y-auto"
      >
        <div className="flex flex-col gap-3.5 p-4 pt-1 pb-nav">{children}</div>
      </div>
    </>
  );
}
