// OpenSky API client with proper rate limiting and backoff
// Rate limits: Anonymous 400/day, Authenticated 4000/day, Feeders 8000/day
// With 4000/day = ~166/hour = ~2.7/minute = 1 request per ~22 seconds MINIMUM

import type { AircraftState, OpenSkyResponse } from '@/types';

// Rate limit aware caching
const MIN_REFRESH_MS = 60000; // 1 minute minimum between API calls
const CACHE_TTL_MS = 60000; // Serve cached data for 1 minute
const BACKOFF_MULTIPLIER = 2;
const MAX_BACKOFF_MS = 600000; // Max 10 minute backoff

interface CacheEntry {
  data: OpenSkyResponse | null;
  timestamp: number;
  status: 'success' | 'rate_limited' | 'error';
  errorMessage?: string;
  backoffUntil: number; // Don't fetch until this time
}

let cache: CacheEntry | null = null;

// OpenSky credentials
const OPENSKY_CLIENT_ID = process.env.OPENSKY_CLIENT_ID || '';
const OPENSKY_CLIENT_SECRET = process.env.OPENSKY_CLIENT_SECRET || '';
const OPENSKY_API_URL = 'https://opensky-network.org/api/states/all';

// OAuth token cache
let authToken: { access_token: string; expires_at: number } | null = null;

async function getAccessToken(): Promise<string | null> {
  if (authToken && authToken.expires_at > Date.now()) {
    return authToken.access_token;
  }
  if (!OPENSKY_CLIENT_ID || !OPENSKY_CLIENT_SECRET) {
    return null;
  }
  try {
    const response = await fetch('https://auth.opensky-network.org/auth/realms/opensky-network/protocol/openid-connect/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'client_credentials',
        client_id: OPENSKY_CLIENT_ID,
        client_secret: OPENSKY_CLIENT_SECRET,
      }),
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) return null;
    const data = await response.json();
    authToken = {
      access_token: data.access_token,
      expires_at: Date.now() + (data.expires_in - 60) * 1000,
    };
    return authToken.access_token;
  } catch {
    return null;
  }
}

export function getCachedData(): CacheEntry | null {
  return cache;
}

export function getCacheAge(): number {
  return cache ? Date.now() - cache.timestamp : Infinity;
}

export function canFetch(): boolean {
  if (!cache) return true;
  const now = Date.now();
  // Respect backoff period after rate limiting
  if (now < cache.backoffUntil) {
    console.log('In backoff period, remaining:', Math.round((cache.backoffUntil - now) / 1000), 's');
    return false;
  }
  // Respect minimum refresh interval
  return now - cache.timestamp >= MIN_REFRESH_MS;
}

export function getBackoffRemaining(): number {
  if (!cache || !cache.backoffUntil) return 0;
  return Math.max(0, cache.backoffUntil - Date.now());
}

export interface FetchResult {
  states: AircraftState[];
  status: 'success' | 'rate_limited' | 'cached' | 'backoff' | 'error';
  errorMessage?: string;
  cachedAt?: number;
  backoffRemaining?: number;
}

export async function fetchAircraftData(
  icaoCodes?: string[],
  bounds?: { lamin: number; lomin: number; lamax: number; lomax: number }
): Promise<FetchResult> {
  const now = Date.now();

  // Check if we're in backoff period
  if (cache && now < cache.backoffUntil) {
    const remaining = cache.backoffUntil - now;
    return {
      states: cache.data?.states?.map(parseOpenSkyState) || [],
      status: 'backoff',
      errorMessage: `Rate limited - waiting ${Math.round(remaining / 1000)}s`,
      cachedAt: cache.timestamp,
      backoffRemaining: remaining,
    };
  }

  // Use cache if still valid and not forced refresh
  if (cache && now - cache.timestamp < CACHE_TTL_MS) {
    return {
      states: cache.data?.states?.map(parseOpenSkyState) || [],
      status: 'cached',
      cachedAt: cache.timestamp,
    };
  }

  // Build URL
  let url = OPENSKY_API_URL;
  if (bounds) {
    url += `?lamin=${bounds.lamin}&lomin=${bounds.lomin}&lamax=${bounds.lamax}&lomax=${bounds.lomax}`;
  } else if (icaoCodes && icaoCodes.length > 0) {
    url += `?icao24=${icaoCodes.join('&icao24=')}`;
  }

  try {
    const token = await getAccessToken();
    const headers: Record<string, string> = { 'Accept': 'application/json' };
    if (token) headers['Authorization'] = `Bearer ${token}`;

    console.log('Fetching OpenSky:', url, token ? '(auth)' : '(anon)');

    const response = await fetch(url, { headers, signal: AbortSignal.timeout(20000) });

    // Handle rate limiting with exponential backoff
    if (response.status === 429) {
      // Check Retry-After header
      const retryAfter = response.headers.get('Retry-After');
      let backoffMs = retryAfter ? parseInt(retryAfter) * 1000 : 60000; // Default 1 min
      
      // Exponential backoff if we keep getting rate limited
      if (cache?.status === 'rate_limited') {
        const previousBackoff = cache.backoffUntil - cache.timestamp;
        backoffMs = Math.min(previousBackoff * BACKOFF_MULTIPLIER, MAX_BACKOFF_MS);
      }

      console.warn('Rate limited! Backing off for', Math.round(backoffMs / 1000), 's');

      const backoffUntil = now + backoffMs;
      cache = {
        ...cache,
        data: cache?.data,
        timestamp: now,
        status: 'rate_limited',
        errorMessage: 'Rate limited',
        backoffUntil,
      };

      return {
        states: cache.data?.states?.map(parseOpenSkyState) || [],
        status: 'rate_limited',
        errorMessage: `Rate limited - backing off ${Math.round(backoffMs / 1000)}s`,
        cachedAt: cache.timestamp,
        backoffRemaining: backoffMs,
      };
    }

    if (!response.ok) {
      const errorMsg = `OpenSky error: ${response.status}`;
      console.error(errorMsg);
      return {
        states: cache?.data?.states?.map(parseOpenSkyState) || [],
        status: 'error',
        errorMessage: errorMsg,
        cachedAt: cache?.timestamp,
      };
    }

    const data: OpenSkyResponse = await response.json();

    // Success - reset backoff
    cache = {
      data,
      timestamp: now,
      status: 'success',
      backoffUntil: 0,
    };

    console.log('OpenSky success:', data.states?.length || 0, 'aircraft');

    return {
      states: data.states?.map(parseOpenSkyState) || [],
      status: 'success',
    };
  } catch (error) {
    const errorMsg = error instanceof Error ? error.message : 'Unknown error';
    console.error('OpenSky error:', errorMsg);
    return {
      states: cache?.data?.states?.map(parseOpenSkyState) || [],
      status: 'error',
      errorMessage: errorMsg,
      cachedAt: cache?.timestamp,
    };
  }
}

function parseOpenSkyState(state: unknown[]): AircraftState {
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
