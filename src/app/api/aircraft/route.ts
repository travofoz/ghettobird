import { NextRequest, NextResponse } from 'next/server';
import { TRACKED_AIRCRAFT, createAircraftStatus } from '@/lib/aircraft';
import { fetchAircraftData, getCachedData, canFetch, getBackoffRemaining } from '@/lib/opensky-cache';
import type { AircraftWithStatus, AircraftState } from '@/types';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

function milesToDegrees(miles: number, latitude: number) {
  const latDelta = miles / 69;
  const lonDelta = miles / (69 * Math.cos(latitude * Math.PI / 180));
  return { latDelta, lonDelta };
}

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const userLat = parseFloat(searchParams.get('lat') || '0');
  const userLon = parseFloat(searchParams.get('lon') || '0');
  const alertRadius = parseFloat(searchParams.get('radius') || '2');
  const showAll = searchParams.get('showAll') === 'true';
  const force = searchParams.get('force') === 'true'; // Force refresh

  try {
    let detectedStates: AircraftState[] = [];
    let fetchStatus: 'success' | 'rate_limited' | 'cached' | 'backoff' | 'error' = 'success';
    let errorMessage = '';
    let cachedAt: number | undefined;
    let backoffRemaining: number | undefined;

    // Check if we can actually fetch (respects backoff)
    if (!force && !canFetch()) {
      const cached = getCachedData();
      backoffRemaining = getBackoffRemaining();
      fetchStatus = 'backoff';
      errorMessage = `Rate limited - retry in ${Math.round(backoffRemaining / 1000)}s`;
      cachedAt = cached?.timestamp;
      detectedStates = cached?.data?.states?.map((s: unknown[]) => ({
        icao24: s[0] as string,
        callsign: s[1] as string | null,
        origin_country: s[2] as string,
        time_position: s[3] as number | null,
        last_contact: s[4] as number,
        longitude: s[5] as number | null,
        latitude: s[6] as number | null,
        baro_altitude: s[7] as number | null,
        on_ground: s[8] as boolean,
        velocity: s[9] as number | null,
        true_track: s[10] as number | null,
        vertical_rate: s[11] as number | null,
        sensors: s[12] as number[],
        geo_altitude: s[13] as number | null,
        squawk: s[14] as string | null,
        spi: s[15] as boolean,
        position_source: s[16] as number,
      })) || [];
    } else {
      // Fetch data
      let fetchResult;
      if (showAll && userLat !== 0 && userLon !== 0) {
        const { latDelta, lonDelta } = milesToDegrees(alertRadius, userLat);
        fetchResult = await fetchAircraftData(undefined, {
          lamin: userLat - latDelta,
          lomin: userLon - lonDelta,
          lamax: userLat + latDelta,
          lomax: userLon + lonDelta,
        });
      } else {
        const icaoCodes = TRACKED_AIRCRAFT.map(a => a.icao24);
        fetchResult = await fetchAircraftData(icaoCodes);
      }

      detectedStates = fetchResult.states;
      fetchStatus = fetchResult.status;
      errorMessage = fetchResult.errorMessage || '';
      cachedAt = fetchResult.cachedAt;
      backoffRemaining = fetchResult.backoffRemaining;
    }

    // Create a map of detected aircraft by icao24
    const detectedMap = new Map<string, AircraftState>();
    detectedStates.forEach(state => {
      if (state.icao24) {
        detectedMap.set(state.icao24.toLowerCase(), state);
      }
    });

    // Build results
    const results: AircraftWithStatus[] = [];

    // Add detected aircraft within 50 miles
    for (const [icao24, state] of detectedMap) {
      const status = createAircraftStatus(state, userLat, userLon, alertRadius);
      if (status.distance !== null && status.distance <= 50) {
        results.push(status);
      }
    }

    // Add tracked aircraft not detected
    for (const aircraft of TRACKED_AIRCRAFT) {
      if (!detectedMap.has(aircraft.icao24.toLowerCase())) {
        results.push({
          tailNumber: aircraft.tailNumber,
          model: aircraft.model,
          hexCode: aircraft.hexCode,
          icao24: aircraft.icao24,
          latitude: null,
          longitude: null,
          altitude: null,
          velocity: null,
          heading: null,
          verticalRate: null,
          onGround: true,
          lastContact: null,
          distance: null,
          inRange: false,
          lastSeen: 'Not detected',
          isTracked: true,
          operator: aircraft.operator,
        });
      }
    }

    // Sort: tracked first, then by distance
    results.sort((a, b) => {
      const aTracked = a.isTracked ? 0 : 1;
      const bTracked = b.isTracked ? 0 : 1;
      if (aTracked !== bTracked) return aTracked - bTracked;
      if (a.distance === null && b.distance === null) return 0;
      if (a.distance === null) return 1;
      if (b.distance === null) return -1;
      return a.distance - b.distance;
    });

    const cache = getCachedData();

    return NextResponse.json({
      success: true,
      timestamp: new Date().toISOString(),
      aircraft: results,
      trackedCount: TRACKED_AIRCRAFT.length,
      detectedCount: results.filter(r => r.latitude !== null).length,
      api: {
        status: fetchStatus,
        message: errorMessage,
        cachedAt,
        cacheAgeSeconds: cachedAt ? Math.round((Date.now() - cachedAt) / 1000) : undefined,
        backoffRemainingSeconds: backoffRemaining ? Math.round(backoffRemaining / 1000) : undefined,
        canFetch: canFetch(),
      },
    });

  } catch (error) {
    console.error('Error in aircraft API:', error);

    const errorResults: AircraftWithStatus[] = TRACKED_AIRCRAFT.map(aircraft => ({
      tailNumber: aircraft.tailNumber,
      model: aircraft.model,
      hexCode: aircraft.hexCode,
      icao24: aircraft.icao24,
      latitude: null,
      longitude: null,
      altitude: null,
      velocity: null,
      heading: null,
      verticalRate: null,
      onGround: true,
      lastContact: null,
      distance: null,
      inRange: false,
      lastSeen: 'Error',
      isTracked: true,
      operator: aircraft.operator,
    }));

    return NextResponse.json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to fetch aircraft data',
      timestamp: new Date().toISOString(),
      aircraft: errorResults,
      api: { status: 'error', message: error instanceof Error ? error.message : 'Unknown error' },
    }, { status: 500 });
  }
}
