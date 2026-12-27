// Our own pop-up dialog and menu, so they look the same everywhere.
import { createContext, useContext, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';

import { Button, type ButtonKind } from './Button';
import { Icon, type IconName } from './Icon';

export type Choice = { label: string; kind?: ButtonKind; onClick?: () => void };
type DialogData = { title: string; message?: string; choices: Choice[] };

export type MenuItem = { label: string; icon: IconName; danger?: boolean; onClick: () => void };
/** button: what was tapped; the menu opens over it */
type MenuData = { label: string; button: HTMLElement; items: MenuItem[] };

const DialogContext = createContext<(dialog: DialogData) => void>(() => {});
const MenuContext = createContext<(menu: MenuData) => void>(() => {});
/** Ask or tell something in the middle of the screen. */
export const useDialog = () => useContext(DialogContext);
/** A short list of actions, dropping from the button that opened it. */
export const useMenu = () => useContext(MenuContext);

export function DialogProvider({ children }: { children: ReactNode }) {
  const [dialog, setDialog] = useState<DialogData | null>(null);
  const [menu, setMenu] = useState<MenuData | null>(null);
  return (
    <DialogContext.Provider value={setDialog}>
      <MenuContext.Provider value={setMenu}>
        {children}
        {menu && <Menu {...menu} onClose={() => setMenu(null)} />}
        {dialog && (
          <div className="absolute inset-0 z-50 flex flex-col justify-center p-6">
            <button type="button" aria-label="Dismiss" className="absolute inset-0 bg-black/75" onClick={() => setDialog(null)} />
            <div role="dialog" aria-modal="true" aria-label={dialog.title} className="relative flex flex-col gap-2.5 rounded-3xl bg-card p-4">
              <h2 className="text-[17px] font-bold">{dialog.title}</h2>
              {dialog.message && <p className="text-[13px] text-muted">{dialog.message}</p>}
              {dialog.choices.map((choice) => (
                <Button
                  key={choice.label}
                  kind={choice.kind ?? 'secondary'}
                  onClick={() => {
                    setDialog(null);
                    choice.onClick?.();
                  }}
                >
                  {choice.label}
                </Button>
              ))}
            </div>
          </div>
        )}
      </MenuContext.Provider>
    </DialogContext.Provider>
  );
}

const EDGE = 12; // pixels kept free around the menu

function Menu({ label, button, items, onClose }: MenuData & { onClose: () => void }) {
  const screen = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (!screen.current || !panel.current) return;
    const around = screen.current.getBoundingClientRect();
    const from = button.getBoundingClientRect();
    const height = panel.current.offsetHeight;
    const down = from.top - around.top;
    // no room below: line its bottom up with the button instead
    const top = down + height > around.height - EDGE ? from.bottom - around.top - height : down;
    panel.current.style.top = `${Math.max(EDGE, top)}px`;
    panel.current.style.right = `${Math.max(EDGE, around.right - from.right)}px`;
    panel.current.focus({ preventScroll: true });
  }, [button]);

  const close = () => {
    onClose();
    button.focus({ preventScroll: true });
  };

  const onKeyDown = (event: KeyboardEvent) => {
    const rows = [...(panel.current?.querySelectorAll('button') ?? [])];
    const at = rows.findIndex((row) => row === document.activeElement);
    if (event.key === 'ArrowDown') rows[(at + 1) % rows.length]?.focus();
    else if (event.key === 'ArrowUp') rows[at <= 0 ? rows.length - 1 : at - 1]?.focus();
    else if (event.key === 'Escape' || event.key === 'Tab') close();
    else return;
    event.preventDefault();
    event.stopPropagation(); // so Escape doesn't also close the page underneath
  };

  return (
    <div ref={screen} className="absolute inset-0 z-50">
      <button type="button" tabIndex={-1} aria-label="Dismiss" className="absolute inset-0" onClick={close} />
      <div
        ref={panel}
        role="menu"
        aria-label={label}
        tabIndex={-1}
        onKeyDown={onKeyDown}
        className="absolute flex max-w-[calc(100%-24px)] min-w-55 origin-top-right animate-appear flex-col rounded-[28px] border border-white/15 bg-raised/75 py-2.5 shadow-2xl shadow-black/60 outline-none backdrop-blur-xl motion-reduce:animate-none"
      >
        {items.map((item) => (
          <button
            key={item.label}
            type="button"
            role="menuitem"
            onClick={() => {
              close();
              item.onClick();
            }}
            className={`flex min-h-12 items-center gap-4 px-6 text-left text-[17px] active:bg-white/10 ${item.danger ? 'text-danger' : 'text-chalk'}`}
          >
            <Icon name={item.icon} size={21} />
            <span className="min-w-0 truncate">{item.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
