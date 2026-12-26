import type { ReactNode } from 'react';

import { IconButton } from './Button';

/** A panel that slides up from the bottom, with the page still visible behind it. */
export function Sheet({ title, onClose, children, footer }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode }) {
  return (
    <div className="absolute inset-0 z-30 flex flex-col justify-end">
      <button type="button" tabIndex={-1} aria-label="Dismiss" className="absolute inset-0 bg-black/60" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="relative flex max-h-[85%] animate-rise flex-col rounded-t-3xl bg-card motion-reduce:animate-none"
      >
        <header className="flex min-h-14 items-center justify-between pr-1.5 pl-4">
          <h1 className="text-[20px] font-extrabold">{title}</h1>
          <IconButton icon="close" label="Close" onClick={onClose} />
        </header>
        <div
          className={`flex min-h-0 flex-1 flex-col gap-3.5 overflow-y-auto px-4 pt-1 ${
            footer ? 'pb-4' : 'pb-[calc(env(safe-area-inset-bottom)+20px)]'
          }`}
        >
          {children}
        </div>
        {footer && (
          <footer className="flex flex-col border-t border-line px-4 pt-2.5 pb-[calc(env(safe-area-inset-bottom)+10px)]">{footer}</footer>
        )}
      </div>
    </div>
  );
}
