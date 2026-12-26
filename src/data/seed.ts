// Made-up gyms and climbers so the social screens have something to show
// before there's a real server. Delete this file once accounts exist.
import type { Climber, Group, Gym, Post } from '../types';

export const GYMS: Gym[] = [
  { id: 'harbor', name: 'Harbor Boulders' },
  { id: 'elm', name: 'Elm Street Climbing' },
  { id: 'mystic', name: 'Mystic Wall' },
];

export const CLIMBERS: Climber[] = [
  { id: 'maya', name: 'Maya R.', username: 'maya.climbs', gymId: 'harbor', weekSessions: 3, weekClimbs: 9, hardest: 5 },
  { id: 'dev', name: 'Dev P.', username: 'devonrock', gymId: 'harbor', weekSessions: 2, weekClimbs: 7, hardest: 7 },
  { id: 'noor', name: 'Noor A.', username: 'noor_a', gymId: 'harbor', weekSessions: 1, weekClimbs: 4, hardest: 3 },
  { id: 'jules', name: 'Jules K.', username: 'juleskay', gymId: 'elm', weekSessions: 4, weekClimbs: 11, hardest: 6 },
  { id: 'sam', name: 'Sam T.', username: 'sam_sends', gymId: 'mystic', weekSessions: 2, weekClimbs: 5, hardest: 4 },
];

export const TAKEN_USERNAMES = CLIMBERS.map((c) => c.username);

/** Public groups anyone can find or join by code. */
export const PUBLIC_GROUPS: Group[] = [
  { id: 'crux', name: 'Crux Crew', gymId: 'harbor', code: 'CRUX42', memberIds: ['maya', 'noor'], mine: false },
  { id: 'dawn', name: 'Dawn Patrol', gymId: 'harbor', code: 'DAWN67', memberIds: ['dev'], mine: false },
  { id: 'slab', name: 'Slab Society', gymId: 'elm', code: 'SLAB88', memberIds: ['jules'], mine: false },
  { id: 'cave', name: 'Cave Dwellers', gymId: 'mystic', code: 'CAVE35', memberIds: ['sam', 'dev'], mine: false },
];

/** Use useGymName in components; it knows the gyms you've added. */
export function gymName(id: string, added: Gym[]): string {
  return [...GYMS, ...added].find((g) => g.id === id)?.name ?? 'Unknown gym';
}

export function climberName(id: string): string {
  return CLIMBERS.find((c) => c.id === id)?.name ?? 'Climber';
}

export function seedPosts(now: number): Post[] {
  const hour = 60 * 60 * 1000;
  return [
    {
      id: 'seed-1', authorId: 'maya', gymId: 'harbor', createdAt: now - 2 * hour,
      grade: 4, color: 'Yellow', attempts: 6, sent: true, styles: ['Slab', 'Crimpy'],
      caption: 'Finally stuck the last move. Heel hook was the whole secret.',
      music: { kind: 'loop', id: 'send-train' }, video: { kind: 'demo', id: 'slab' },
      bumps: ['dev', 'noor'],
      comments: [{ id: 'c1', authorId: 'dev', text: 'That heel! Stealing this beta.', at: now - hour, likes: ['maya'] }],
    },
    {
      id: 'seed-2', authorId: 'dev', gymId: 'harbor', createdAt: now - 20 * hour,
      grade: 6, color: 'Green', attempts: 14, sent: false, styles: ['Cave', 'Overhang', 'Dyno'],
      caption: 'Cave project, session three. Anyone have beta for the second dyno?',
      music: { kind: 'none' }, video: { kind: 'demo', id: 'cave' },
      bumps: ['maya'], comments: [],
    },
    {
      id: 'seed-3', authorId: 'jules', gymId: 'elm', createdAt: now - 28 * hour,
      grade: 3, color: 'Pink', attempts: 1, sent: true, styles: ['Slopers'],
      caption: 'Flashed the new arete set.',
      music: { kind: 'loop', id: 'slab-flow' }, video: { kind: 'demo', id: 'arete' },
      bumps: ['sam', 'maya', 'noor'], comments: [],
    },
    {
      id: 'seed-4', authorId: 'sam', gymId: 'mystic', createdAt: now - 50 * hour,
      grade: 2, color: 'Blue', attempts: 3, sent: true, styles: ['Slab'],
      caption: 'First V2 outside my comfort zone.',
      music: { kind: 'loop', id: 'warm-up' }, video: { kind: 'demo', id: 'slab' },
      bumps: [], comments: [],
    },
  ];
}
