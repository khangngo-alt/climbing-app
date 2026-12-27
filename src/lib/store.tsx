// One place that holds the app's data, saves it on the device, and cleans up video files
// nothing points to anymore. With an account, it also hands every change to cloudSync.
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';

import { useToast } from '../components/Toast';
import type { AppState } from '../types';
import { removeFiles, uploadClip, UploadProblem } from './cloudClips';
import { bringOver, leftBehind, opsFor } from './cloudMap';
import { createSync, type Sync, type SyncStatus } from './cloudSync';
import { clipsToUpload, emptyState, makeId, reducer, referencedFiles, referencedVideos, type Action } from './logic';
import { loadState, saveState } from './savedState';
import { deleteVideo } from './videoStore';

export type Cloud = Pick<Sync, 'refresh' | 'saveProfile' | 'makeProfile' | 'findPeople' | 'joinGroup' | 'deleteAccount'> & {
  uid: string;
  status: SyncStatus;
  /** you just changed your home gym, and its posts are on their way */
  changingGym: boolean;
  /** try to send everything; how many changes and clips are still only on this device? */
  settle: () => Promise<number>;
  /** move what this phone's demo log holds of your own into the account */
  bringOver: () => void;
};

type Store = {
  state: AppState;
  dispatch: (action: Action) => void;
  /** null in the demo */
  cloud: Cloud | null;
};
const StoreContext = createContext<Store | null>(null);

const NOT_UPLOADED: Record<UploadProblem['why'], string | null> = {
  offline: null, // goes up by itself later
  gone: null, // the clip's place already says so
  'too-big': 'That clip is too big to upload, so it stays on this device',
  refused: 'Clip storage isn’t ready, so your clip stays on this device for now',
};

/** `uid`: whose data. `keep`: off for the sign-up screen, which only borrows the store. */
export function StoreProvider({ uid = null, keep = true, children }: { uid?: string | null; keep?: boolean; children: ReactNode }) {
  const toast = useToast();
  const [state, setState] = useState<AppState>(() => (keep ? loadState(uid) : emptyState));
  const [status, setStatus] = useState<SyncStatus>('loading');
  const latest = useRef(state); // so two changes in a row build on each other
  const previousVideos = useRef<Set<string> | null>(null);

  const show = (next: AppState) => {
    latest.current = next;
    setState(next);
  };
  /** Change something of ours: on screen now, on the server as soon as possible. */
  const change = (next: AppState) => {
    const before = latest.current;
    show(next);
    if (uid) sync?.push(opsFor(before, next, uid, referencedFiles));
  };

  const [sync] = useState(() =>
    uid
      ? createSync(uid, {
          getState: () => latest.current,
          onData: (data) => show(reducer(latest.current, { type: 'sync', data })),
          onStatus: setStatus,
          onMessage: (message) => show(reducer(latest.current, { type: 'receiveMessage', message })),
          onRefused: () => toast('Something couldn’t be saved, so it was put back'),
        })
      : null,
  );

  const dispatch = (action: Action) => {
    const next = reducer(latest.current, action);
    if (next === latest.current) return;
    if (action.type === 'meet') show(next); // not ours, so nothing to send
    else change(next);
  };

  useEffect(() => {
    if (keep) saveState(uid, state);
    const now = referencedVideos(state);
    previousVideos.current?.forEach((name) => {
      if (!now.has(name)) void deleteVideo(name);
    });
    previousVideos.current = now;
  }, [state, uid, keep]);

  useEffect(() => sync?.start(), [sync]);

  const homeGym = state.profile?.gymId;
  const lastGym = useRef(homeGym);
  const [changingGym, setChangingGym] = useState(false);
  useEffect(() => {
    const before = lastGym.current;
    lastGym.current = homeGym;
    if (!sync || before === undefined || before === homeGym) return;
    setChangingGym(true);
    void sync.refresh().finally(() => setChangingGym(false));
  }, [homeGym, sync]);

  // after the effects above, so clips of posts that expire here get cleaned up too
  const ready = !uid || status === 'ready';
  useEffect(() => {
    if (ready) dispatch({ type: 'emptyOldTrash', now: Date.now() });
  }, [ready]);

  // clips go up one at a time, after the post they belong to
  const uploading = useRef<Promise<void> | null>(null);
  const failed = useRef(new Set<string>()); // not tried again until the next visit, or until we're back online
  const uploadClips = (): Promise<void> => {
    uploading.current ??= (async () => {
      for (;;) {
        const next = clipsToUpload(latest.current).find((v) => v.kind === 'saved' && !failed.current.has(v.name));
        if (!uid || next?.kind !== 'saved') return;
        try {
          const file = await uploadClip(uid, next);
          dispatch({ type: 'clipUploaded', name: next.name, ...file });
          // the post was deleted for good meanwhile
          if (!referencedFiles(latest.current).has(file.path)) await removeFiles([file.path, ...(file.poster ? [file.poster] : [])]);
        } catch (error) {
          failed.current.add(next.name);
          const message = NOT_UPLOADED[error instanceof UploadProblem ? error.why : 'refused'];
          if (message) toast(message);
        }
      }
    })().finally(() => {
      uploading.current = null;
    });
    return uploading.current;
  };
  useEffect(() => {
    if (uid && status === 'ready') void uploadClips();
  }, [uid, status, state]);
  useEffect(() => {
    if (!uid) return;
    const online = () => {
      failed.current.clear();
      void uploadClips();
    };
    window.addEventListener('online', online);
    return () => window.removeEventListener('online', online);
  }, [uid]);

  const cloud: Cloud | null = uid && sync
    ? {
        ...sync,
        uid,
        status,
        changingGym,
        settle: async () => {
          await uploadClips();
          await sync.flush();
          return sync.unsent() + clipsToUpload(latest.current).length;
        },
        bringOver: () => {
          const local = loadState(null);
          change(bringOver(latest.current, local, makeId, Date.now()));
          saveState(null, leftBehind(local));
        },
      }
    : null;

  return <StoreContext.Provider value={{ state, dispatch, cloud }}>{children}</StoreContext.Provider>;
}

export function useStore(): Store {
  const store = useContext(StoreContext);
  if (!store) throw new Error('useStore must be used inside StoreProvider');
  return store;
}
