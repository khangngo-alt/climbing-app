import type { Ref } from 'react';

/** A soft blur of a clip, behind one that doesn't fill its box, so there are no black bars. Fill it with `drawBlur`. */
export function ClipBlur({ ref }: { ref: Ref<HTMLCanvasElement> }) {
  return <canvas ref={ref} data-blur aria-hidden="true" width={32} height={18} className="pointer-events-none absolute inset-0 size-full scale-125 object-cover opacity-60 blur-2xl" />;
}

/** Copy what a picture or video shows right now. It's tiny, because it gets blurred anyway. */
export function drawBlur(canvas: HTMLCanvasElement | null, from: HTMLImageElement | HTMLVideoElement) {
  canvas?.getContext('2d')?.drawImage(from, 0, 0, canvas.width, canvas.height);
}
