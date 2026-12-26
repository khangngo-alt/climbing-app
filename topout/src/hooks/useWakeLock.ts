import { useEffect } from 'react';

/** Keep the screen on while this component is showing, where the device allows it. */
export function useWakeLock() {
  useEffect(() => {
    let lock: WakeLockSentinel | null = null;
    let done = false;

    const request = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const next = await navigator.wakeLock?.request('screen');
        if (done) void next?.release();
        else lock = next ?? null;
      } catch {
        // refused (low battery, unsupported view): the screen may dim
      }
    };

    void request();
    // the lock is dropped whenever the app goes to the background
    document.addEventListener('visibilitychange', request);
    return () => {
      done = true;
      document.removeEventListener('visibilitychange', request);
      void lock?.release();
    };
  }, []);
}
