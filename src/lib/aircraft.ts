// Aircraft data and constants
import type { TrackedAircraft, AircraftState, AircraftWithStatus } from '@/types';
import { calculateDistanceMiles } from './distance';

// Columbus Police Department Helicopters
// All tail numbers follow N55xCP pattern (CP = Columbus Police)
// Source: FAA Registry confirms these are registered to City of Columbus
export const TRACKED_AIRCRAFT: TrackedAircraft[] = [
  {
    tailNumber: 'N551CP',
    model: 'MD 530F',
    hexCode: 'A70719',
    icao24: '70719',
    operator: 'Columbus Police',
  },
  {
    tailNumber: 'N552CP',
    model: 'Bell 505',
    hexCode: 'A70AD0',
    icao24: '70ad0',
    operator: 'Columbus Police',
  },
  {
    tailNumber: 'N553CP',
    model: 'MD 530F',
    hexCode: 'A70E87',
    icao24: '70e87',
    operator: 'Columbus Police',
  },
  {
    tailNumber: 'N556CP',
    model: 'MD 530F',
    hexCode: 'A71603',
    icao24: '71603',
    operator: 'Columbus Police',
  },
  {
    tailNumber: 'N557CP',
    model: 'MD 530F',
    hexCode: 'A719AC',
    icao24: '719ac',
    operator: 'Columbus Police',
  },
  {
    tailNumber: 'N559CP',
    model: 'Bell 505',
    hexCode: 'A7211E',
    icao24: '7211e',
    operator: 'Columbus Police',
  },
];

// Create a map for quick lookup by icao24
export const AIRCRAFT_BY_ICAO = new Map(
  TRACKED_AIRCRAFT.map((aircraft) => [aircraft.icao24.toLowerCase(), aircraft])
);

// OpenSky Network API endpoints
export const OPENSKY_API_URL = 'https://opensky-network.org/api/states/all';
export const OPENSKY_BOUNDS_URL = 'https://opensky-network.org/api/states/all';

// Extend TrackedAircraft to include operator
declare module '@/types' {
  interface TrackedAircraft {
    operator?: string;
  }
}

// Convert OpenSky state array to AircraftState object
export function parseOpenSkyState(state: unknown[]): AircraftState {
  return {
    icao24: state[0] as string,
    callsign: state[1] as string | null,
    origin_country: state[2] as string,
    time_position: state[3] as number | null,
    last_contact: state[4] as number,
    longitude: state[5] as number | null,
    latitude: state[6] as number | null,
    baro_altitude: state[7] as number | null,
    on_ground: state[8] as boolean,
    velocity: state[9] as number | null,
    true_track: state[10] as number | null,
    vertical_rate: state[11] as number | null,
    sensors: state[12] as number[],
    geo_altitude: state[13] as number | null,
    squawk: state[14] as string | null,
    spi: state[15] as boolean,
    position_source: state[16] as number,
  };
}

// Convert meters to feet
export function metersToFeet(meters: number | null): number | null {
  if (meters === null) return null;
  return meters * 3.28084;
}

// Convert m/s to knots
export function metersPerSecondToKnots(ms: number | null): number | null {
  if (ms === null) return null;
  return ms * 1.94384;
}

// Convert m/s to ft/min for vertical rate
export function metersPerSecondToFeetPerMinute(ms: number | null): number | null {
  if (ms === null) return null;
  return ms * 196.85;
}

// Format time since last contact
export function formatLastSeen(timestamp: number | null): string {
  if (timestamp === null) return 'Unknown';

  const now = Date.now();
  const diff = now - timestamp * 1000; // Convert to milliseconds

  if (diff < 0) return 'Future time';
  if (diff < 60000) return 'Just now';
  if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`;
  if (diff < 86400000) return `${Math.floor(diff / 3600000)}h ago`;
  return `${Math.floor(diff / 86400000)}d ago`;
}

// Create AircraftWithStatus from OpenSky state
export function createAircraftStatus(
  state: AircraftState,
  userLat: number,
  userLon: number,
  alertRadiusMiles: number
): AircraftWithStatus {
  const tracked = AIRCRAFT_BY_ICAO.get(state.icao24.toLowerCase());

  let distance: number | null = null;
  let inRange = false;

  if (state.latitude !== null && state.longitude !== null) {
    distance = calculateDistanceMiles(userLat, userLon, state.latitude, state.longitude);
    inRange = distance <= alertRadiusMiles;
  }

  return {
    tailNumber: tracked?.tailNumber || state.callsign?.trim() || state.icao24.toUpperCase(),
    model: tracked?.model || 'Unknown',
    hexCode: tracked?.hexCode || state.icao24.toUpperCase(),
    icao24: state.icao24,
    latitude: state.latitude,
    longitude: state.longitude,
    altitude: metersToFeet(state.baro_altitude),
    velocity: metersPerSecondToKnots(state.velocity),
    heading: state.true_track,
    verticalRate: metersPerSecondToFeetPerMinute(state.vertical_rate),
    onGround: state.on_ground,
    lastContact: state.last_contact ? new Date(state.last_contact * 1000) : null,
    distance,
    inRange,
    lastSeen: formatLastSeen(state.time_position || state.last_contact),
    isTracked: !!tracked,
    operator: tracked?.operator,
  };
}
