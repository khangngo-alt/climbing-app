import type { ReactNode } from 'react';

import { IconButton } from './Button';

/** A tab screen: title at the top, scrolling content below. */
export function Screen({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex h-full flex-col pt-safe">
      <header className="flex min-h-13 items-center px-4">
        <h1 className="text-[28px] font-extrabold">{title}</h1>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="flex flex-col gap-3.5 p-4 pt-1 pb-nav">{children}</div>
      </div>
    </div>
  );
}

/** A screen that slides over the tabs, with a close button. */
export function OverlayScreen({
  title,
  onClose,
  children,
  footer,
  action,
  back = false,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  /** a button for the top right corner; the way out moves to the left */
  action?: ReactNode;
  /** the way out is an arrow back to the page before */
  back?: boolean;
}) {
  return (
    <div className="absolute inset-0 flex flex-col bg-canvas pt-safe">
      {action || back ? (
        // equal sides keep the title centered
        <header className="grid min-h-13 grid-cols-[5rem_1fr_5rem] items-center px-2">
          <IconButton icon={back ? 'back' : 'close'} label={back ? 'Back' : 'Close'} onClick={onClose} />
          <h1 className="truncate text-center text-[17px] font-bold">{title}</h1>
          <div className="flex justify-end">{action}</div>
        </header>
      ) : (
        <header className="flex min-h-13 items-center justify-between gap-3 pr-2 pl-4">
          <h1 className="text-[17px] font-bold">{title}</h1>
          <IconButton icon="close" label="Close" onClick={onClose} />
        </header>
      )}
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="flex flex-col gap-3.5 p-4 pt-1 pb-8">{children}</div>
      </div>
      {footer && (
        <footer className="flex flex-col border-t border-line px-4 pt-2.5 pb-[calc(env(safe-area-inset-bottom)+10px)]">
          {footer}
        </footer>
      )}
    </div>
  );
}
