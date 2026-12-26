// The copy of the app's data kept on this device: one for the demo, and one for each account.
import { CLIMBERS } from '../data/seed';
import type { AppState } from '../types';
import { emptyState, parseState } from './logic';
import { withoutSamples } from './withoutSamples';

const KEY = 'topout-state-v1';
/** uid: null is the demo, or the app before it had accounts. */
const keyFor = (uid: string | null) => (uid ? `${KEY}:${uid}` : KEY);

export function loadState(uid: string | null): AppState {
  try {
    const saved = parseState(localStorage.getItem(keyFor(uid)), uid ? [] : CLIMBERS) ?? emptyState;
    return uid ? saved : withoutSamples(saved);
  } catch {
    return emptyState; // storage blocked (some private windows)
  }
}

export function saveState(uid: string | null, state: AppState) {
  try {
    localStorage.setItem(keyFor(uid), JSON.stringify(state));
  } catch {
    // storage full or blocked: keep working for this visit
  }
}

export function forgetState(uid: string) {
  try {
    localStorage.removeItem(keyFor(uid));
  } catch {
    // nothing was stored either
  }
}
