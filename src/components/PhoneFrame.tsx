import type { ReactNode } from 'react';

import { useKeyboardSpace } from '../hooks/useKeyboardSpace';

/** On a computer (mouse, wide window) draw the app at phone size. No effect on a phone. */
export function PhoneFrame({ children }: { children: ReactNode }) {
  useKeyboardSpace();
  return (
    <div className="app-frame flex h-dvh items-center justify-center bg-black">
      <div className="relative h-full w-full overflow-hidden bg-canvas sm:pointer-fine:h-[min(844px,calc(100dvh-24px))] sm:pointer-fine:w-[390px] sm:pointer-fine:rounded-[40px] sm:pointer-fine:border-[6px] sm:pointer-fine:border-raised">
        {children}
      </div>
    </div>
  );
}
