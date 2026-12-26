import { CLIMBERS, PUBLIC_GROUPS } from '../data/seed';
import { useStore } from '../lib/store';
import type { Climber, Group } from '../types';

/** Other people: samples in the demo, real climbers with an account. */
export function useClimbers(): { climbers: Climber[]; publicGroups: Group[]; find: (id: string) => Climber | undefined; nameOf: (id: string) => string } {
  const { state, cloud } = useStore();
  const climbers = cloud ? state.people : CLIMBERS;
  const find = (id: string) => climbers.find((c) => c.id === id);
  return { climbers, publicGroups: cloud ? state.publicGroups : PUBLIC_GROUPS, find, nameOf: (id) => find(id)?.name ?? 'Climber' };
}
