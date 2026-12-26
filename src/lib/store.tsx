// One place that holds the app's data, saves it on the device, and cleans up
// video files nothing points to anymore.
import { createContext, useContext, useEffect, useReducer, useRef, type ReactNode } from 'react';

import { CLIMBERS } from '../data/seed';
import type { AppState } from '../types';
import { emptyState, parseState, reducer, referencedVideos, type Action } from './logic';
import { deleteVideo } from './videoStore';

const KEY = 'topout-state-v1';

function load(): AppState {
  try {
    return parseState(localStorage.getItem(KEY), CLIMBERS) ?? emptyState;
  } catch {
    return emptyState; // storage blocked (some private windows)
  }
}

type Store = { state: AppState; dispatch: (action: Action) => void };
const StoreContext = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, undefined, load);
  const previousVideos = useRef<Set<string> | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch {
      // storage full or blocked: keep working for this visit
    }

    const now = referencedVideos(state);
    previousVideos.current?.forEach((name) => {
      if (!now.has(name)) void deleteVideo(name);
    });
    previousVideos.current = now;
  }, [state]);

  return <StoreContext.Provider value={{ state, dispatch }}>{children}</StoreContext.Provider>;
}

export function useStore(): Store {
  const store = useContext(StoreContext);
  if (!store) throw new Error('useStore must be used inside StoreProvider');
  return store;
}
