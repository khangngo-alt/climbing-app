import { gymName } from '../data/seed';
import { useStore } from '../lib/store';

/** Turns a gym's id into its name, whether it's a sample or one you added. */
export function useGymName(): (id: string) => string {
  const { gyms } = useStore().state;
  return (id) => gymName(id, gyms);
}
