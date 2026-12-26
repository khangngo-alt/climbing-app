import { useEffect, useEffectEvent, useRef, useState, type PointerEvent, type ReactNode } from 'react';

const HALF = 58; // percent of the screen
const FULL = 92;
const FAR_ENOUGH = 70; // pixels

/** A half-screen panel. Drag its top up for more room, or down to close it. */
export function DragSheet({ title, onClose, children, footer }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode }) {
  const [full, setFull] = useState(false);
  const [drag, setDrag] = useState<number | null>(null); // pixels, down is positive
  const start = useRef<number | null>(null);
  const moved = useRef(false);

  const onKey = useEffectEvent((event: KeyboardEvent) => event.key === 'Escape' && onClose());
  useEffect(() => {
    const listen = (event: KeyboardEvent) => onKey(event);
    window.addEventListener('keydown', listen);
    return () => window.removeEventListener('keydown', listen);
  }, []);

  const onDown = (event: PointerEvent) => {
    start.current = event.clientY;
    moved.current = false;
    // keep getting moves after a quick drag leaves the header; on the target itself, so taps still work
    (event.target as Element).setPointerCapture(event.pointerId);
  };
  const onMove = (event: PointerEvent) => {
    if (start.current === null) return;
    const by = event.clientY - start.current;
    if (!moved.current) {
      if (Math.abs(by) < 5) return; // still just a tap
      moved.current = true;
    }
    setDrag(by);
  };
  const onEnd = () => {
    start.current = null;
    if (drag === null) return;
    setDrag(null);
    if (drag < -FAR_ENOUGH) setFull(true);
    else if (drag > FAR_ENOUGH * 4 || (drag > FAR_ENOUGH && !full)) onClose();
    else if (drag > FAR_ENOUGH) setFull(false);
  };

  const by = drag ?? 0;
  return (
    <div className="absolute inset-0 z-30 flex flex-col justify-end overflow-hidden">
      <button type="button" tabIndex={-1} aria-label="Dismiss" className="absolute inset-0 bg-black/65" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`relative flex animate-rise flex-col keyboard:h-[92%]! rounded-t-[32px] bg-card motion-reduce:animate-none ${
          drag === null ? 'transition-[height,transform] duration-200 ease-out motion-reduce:transition-none' : ''
        }`}
        // up makes it taller; down slides it away
        style={{ height: `min(${FULL}%, ${full ? FULL : HALF}% + ${Math.max(0, -by)}px)`, transform: `translateY(${Math.max(0, by)}px)` }}
      >
        <header
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onEnd}
          onPointerCancel={onEnd}
          className="flex shrink-0 cursor-grab touch-none flex-col items-center border-b border-line pb-3"
        >
          <button
            type="button"
            aria-label={full ? 'Make smaller' : 'Make bigger'}
            onClick={() => !moved.current && setFull(!full)}
            className="flex h-7 w-24 items-center justify-center"
          >
            <span className="h-1 w-9 rounded-full bg-chalk/35" />
          </button>
          <h1 className="text-[17px] font-bold">{title}</h1>
          <button type="button" onClick={onClose} className="sr-only focus:not-sr-only focus:absolute focus:top-3 focus:right-4">
            Close
          </button>
        </header>
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain">{children}</div>
        {footer && <footer className="shrink-0 border-t border-line pb-[calc(var(--safe-bottom)+10px)]">{footer}</footer>}
      </div>
    </div>
  );
}
