// Made-up climbers and groups so the demo has something to show. Accounts never see them:
// use useClimbers in components, which picks these or real people.
import type { Climber, Group } from '../types';

export const CLIMBERS: Climber[] = [
  { id: 'maya', name: 'Maya R.', username: 'maya.climbs', gymId: '', weekSessions: 3, weekClimbs: 9, hardest: 5 },
  { id: 'dev', name: 'Dev P.', username: 'devonrock', gymId: '', weekSessions: 2, weekClimbs: 7, hardest: 7 },
  { id: 'noor', name: 'Noor A.', username: 'noor_a', gymId: '', weekSessions: 1, weekClimbs: 4, hardest: 3 },
  { id: 'jules', name: 'Jules K.', username: 'juleskay', gymId: '', weekSessions: 4, weekClimbs: 11, hardest: 6 },
  { id: 'sam', name: 'Sam T.', username: 'sam_sends', gymId: '', weekSessions: 2, weekClimbs: 5, hardest: 4 },
];

/** Who a new demo starts out friends with. */
export const FIRST_FRIENDS = ['maya', 'dev', 'noor'];

export const TAKEN_USERNAMES = CLIMBERS.map((c) => c.username);

/** Public groups anyone can find or join by code. */
export const PUBLIC_GROUPS: Group[] = [
  { id: 'crux', name: 'Crux Crew', gymId: '', code: 'CRUX42', memberIds: ['maya', 'noor'], mine: false },
  { id: 'dawn', name: 'Dawn Patrol', gymId: '', code: 'DAWN67', memberIds: ['dev'], mine: false },
  { id: 'slab', name: 'Slab Society', gymId: '', code: 'SLAB88', memberIds: ['jules'], mine: false },
  { id: 'cave', name: 'Cave Dwellers', gymId: '', code: 'CAVE35', memberIds: ['sam', 'dev'], mine: false },
];
