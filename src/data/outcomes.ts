import type { Outcome } from '../lib/logic';

/** Each outcome's color, as text and as a picked button. */
export const OUTCOME_LOOK: Record<Outcome, { text: string; tag: string }> = {
  Flash: { text: 'text-flash', tag: 'border-flash bg-flash/20' },
  Send: { text: 'text-send', tag: 'border-send bg-send/20' },
  Attempt: { text: 'text-attempt', tag: 'border-attempt bg-attempt/20' },
};

/** The color for a logged climb: `tries` is how many it took, or null if it isn't sent. */
export function triesLook(tries: number | null): string {
  return OUTCOME_LOOK[tries === null ? 'Attempt' : tries === 1 ? 'Flash' : 'Send'].text;
}
