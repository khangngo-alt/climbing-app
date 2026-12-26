import type { ReactNode } from 'react';

export function Card({ children }: { children: ReactNode }) {
  return <section className="flex flex-col gap-2.5 rounded-2xl bg-card p-3.5">{children}</section>;
}
