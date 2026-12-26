// Files in the public/ folder. They're original, so there are no licensing issues.
import type { DemoClipId, LoopId } from '../types';

const file = (path: string) => `${import.meta.env.BASE_URL}${path}`;
const demo = (name: string) => ({ video: file(`demo/${name}.mp4`), poster: file(`demo/${name}.jpg`) });

export const DEMO_CLIPS: Record<DemoClipId, { video: string; poster: string }> = {
  slab: demo('slab'),
  cave: demo('cave'),
  arete: demo('arete'),
};

export const LOOPS: Record<LoopId, { title: string; mood: string; src: string }> = {
  'warm-up': { title: 'Warm-up', mood: 'mellow', src: file('music/warm-up.mp3') },
  'send-train': { title: 'Send Train', mood: 'hype', src: file('music/send-train.mp3') },
  'slab-flow': { title: 'Slab Flow', mood: 'calm', src: file('music/slab-flow.mp3') },
};
