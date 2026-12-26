// The only file that knows where gyms come from: OpenStreetMap, through its public
// Overpass servers. They're free, shared and sometimes busy, so ask once per visit.
//
// Privacy: OpenStreetMap gets a position rounded to about 1 km. Exact distances are
// worked out here, and the position itself is never stored.
import { parseGyms, type NearbyGym, type Place } from './logic';

const SERVERS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'];
const RADIUS_M = 40_000;

export type GymProblem = 'declined' | 'no-position' | 'no-answer';
export type GymSearch = { gyms: NearbyGym[] } | { problem: GymProblem };

let found: NearbyGym[] | null = null;
/** What the last search this visit found. */
export const foundGyms = () => found;

function whereAmI(): Promise<Place | GymProblem> {
  return new Promise((resolve) => {
    if (!navigator.geolocation) return resolve('no-position');
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve({ lat: coords.latitude, lon: coords.longitude }),
      (error) => resolve(error.code === error.PERMISSION_DENIED ? 'declined' : 'no-position'),
      { timeout: 15_000, maximumAge: 10 * 60_000 },
    );
  });
}

function query({ lat, lon }: Place): string {
  const around = `(around:${RADIUS_M},${lat.toFixed(2)},${lon.toFixed(2)})`;
  return `[out:json][timeout:15];(
    nwr${around}[sport~"climbing|bouldering"][leisure~"sports_centre|fitness_centre|sports_hall"];
    nwr${around}["climbing:indoor"=yes];
  );out center tags 100;`;
}

export async function findNearbyGyms(): Promise<GymSearch> {
  const here = await whereAmI();
  if (typeof here === 'string') return { problem: here };
  for (const server of SERVERS) {
    try {
      const response = await fetch(server, {
        method: 'POST',
        body: new URLSearchParams({ data: query(here) }),
        signal: AbortSignal.timeout(15_000),
      });
      if (!response.ok) continue;
      const data = await response.json();
      if (/error/i.test(data.remark ?? '')) continue; // it gave up part-way
      found = parseGyms(data, here);
      return { gyms: found };
    } catch {
      // busy or unreachable: try the next one
    }
  }
  return { problem: 'no-answer' };
}
