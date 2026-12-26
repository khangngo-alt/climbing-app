import { useEffect } from 'react';

const SMALLEST_KEYBOARD = 60; // pixels; less than this is a browser toolbar, not a keyboard

/**
 * An iPhone draws its keyboard over the page without resizing it. This shrinks the app to the
 * part still showing (see `.app-frame` in index.css), so whatever you're typing in stays visible.
 */
export function useKeyboardSpace() {
  useEffect(() => {
    const view = window.visualViewport;
    if (!view) return;
    const root = document.documentElement;

    const update = () => {
      const open = view.scale < 1.01 && window.innerHeight - view.height > SMALLEST_KEYBOARD;
      const wasOpen = 'keyboard' in root.dataset;
      if (!open) {
        delete root.dataset.keyboard;
        return;
      }
      root.style.setProperty('--app-top', `${view.offsetTop}px`);
      root.style.setProperty('--app-height', `${view.height}px`);
      root.dataset.keyboard = '';
      const field = document.activeElement;
      if (!wasOpen && field?.matches('input, textarea')) requestAnimationFrame(() => field.scrollIntoView({ block: 'center' }));
    };

    update();
    view.addEventListener('resize', update);
    view.addEventListener('scroll', update);
    return () => {
      view.removeEventListener('resize', update);
      view.removeEventListener('scroll', update);
      delete root.dataset.keyboard;
    };
  }, []);
}
