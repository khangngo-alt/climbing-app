// Our own pop-up dialog, so it looks the same everywhere.
import { createContext, useContext, useState, type ReactNode } from 'react';

import { Button, type ButtonKind } from './Button';

export type Choice = { label: string; kind?: ButtonKind; onClick?: () => void };
type DialogData = { title: string; message?: string; choices: Choice[] };

const DialogContext = createContext<(dialog: DialogData) => void>(() => {});
export const useDialog = () => useContext(DialogContext);

export function DialogProvider({ children }: { children: ReactNode }) {
  const [dialog, setDialog] = useState<DialogData | null>(null);
  return (
    <DialogContext.Provider value={setDialog}>
      {children}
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
    </DialogContext.Provider>
  );
}
