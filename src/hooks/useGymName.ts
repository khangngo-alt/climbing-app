import { useStore } from '../lib/store';

/** Turns a gym's id into its name. */
export function useGymName(): (id: string) => string {
  const { gyms } = useStore().state;
  return (id) => (id ? (gyms.find((g) => g.id === id)?.name ?? 'Unknown gym') : 'No gym yet');
}
