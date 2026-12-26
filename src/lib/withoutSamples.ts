// The demo used to come with made-up gyms and posts. This clears them out of data saved back
// then, and leaves everything of yours. Pure, with type-only imports, so the tests can load it.
import type { AppState } from '../types';

const GYMS = new Set(['harbor', 'elm', 'mystic']);
const POST = /^seed-\d+$/;

export function withoutSamples(state: AppState): AppState {
  // a climb "at" a made-up gym stays, just without a gym
  const real = <T extends { gymId: string }>(item: T): T => (GYMS.has(item.gymId) ? { ...item, gymId: '' } : item);
  return {
    ...state,
    profile: state.profile && real(state.profile),
    sessions: state.sessions.map(real),
    posts: state.posts.filter((p) => !POST.test(p.id)).map(real),
    drafts: state.drafts.map(real),
    trash: state.trash.map((t) => ({ ...t, post: real(t.post) })),
    groups: state.groups.map(real),
  };
}
