import type { ReactNode } from 'react';

/** A pill toggle that stays put, with the selected page scrolling underneath it. */
export function SegmentedTabs<T extends string>({
  label,
  tabs,
  selected,
  onSelect,
  children,
}: {
  label: string;
  tabs: { id: T; label: string }[];
  selected: T;
  onSelect: (id: T) => void;
  children: ReactNode;
}) {
  return (
    <>
      <div role="tablist" aria-label={label} className="mx-4 mb-3 flex shrink-0 rounded-full bg-raised">
        {tabs.map((t) => (
          // the button is 44px tall for easy tapping; the visible pill sits inside it
          <button
            key={t.id}
            type="button"
            role="tab"
            id={`tab-${t.id}`}
            aria-selected={t.id === selected}
            aria-controls="tab-panel"
            onClick={() => onSelect(t.id)}
            className="min-h-11 flex-1 p-1 text-sm font-semibold active:opacity-70"
          >
            <span
              className={`flex h-9 items-center justify-center rounded-full transition-colors motion-reduce:transition-none ${
                t.id === selected ? 'bg-chalk text-canvas' : 'text-muted'
              }`}
            >
              {t.label}
            </span>
          </button>
        ))}
      </div>

      {/* the key makes each page open at the top instead of keeping the last one's scroll */}
      <div
        key={selected}
        role="tabpanel"
        id="tab-panel"
        aria-labelledby={`tab-${selected}`}
        className="min-h-0 flex-1 overflow-y-auto"
      >
        <div className="flex flex-col gap-3.5 p-4 pt-1 pb-8">{children}</div>
      </div>
    </>
  );
}
