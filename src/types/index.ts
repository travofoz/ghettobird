export interface TrackedAircraft {
  tailNumber: string;
  model: string;
  hexCode: string; // Full hex code with 'A' prefix (e.g., A70719)
  icao24: string; // ICAO24 format without 'A' prefix for OpenSky API
  operator?: string; // Optional operator name
}

export interface AircraftState {
  icao24: string;
  callsign: string | null;
  origin_country: string;
  time_position: number | null;
  last_contact: number;
  longitude: number | null;
  latitude: number | null;
  baro_altitude: number | null; // in meters
  on_ground: boolean;
  velocity: number | null; // in m/s
  true_track: number | null; // heading in degrees
  vertical_rate: number | null; // in m/s
  sensors: number[];
  geo_altitude: number | null;
  squawk: string | null;
  spi: boolean;
  position_source: number;
}

export interface AircraftWithStatus {
  tailNumber: string;
  model: string;
  hexCode: string;
  icao24: string;
  latitude: number | null;
  longitude: number | null;
  altitude: number | null; // in feet
  velocity: number | null; // in knots
  heading: number | null;
  verticalRate: number | null; // in ft/min
  onGround: boolean;
  lastContact: Date | null;
  distance: number | null; // in miles from user
  inRange: boolean;
  lastSeen: string;
  history?: PositionHistory[]; // Flight path history
  isTracked?: boolean; // Whether this is a tracked aircraft
  operator?: string; // Operator name for tracked aircraft
}

export interface PositionHistory {
  latitude: number;
  longitude: number;
  altitude: number | null;
  timestamp: number; // Unix timestamp
}

export interface UserLocation {
  latitude: number;
  longitude: number;
  accuracy?: number;
}

export interface AlertSettings {
  radiusMiles: number;
  notificationsEnabled: boolean;
  soundEnabled: boolean;
  showAllAircraft: boolean; // Show all aircraft in area, not just tracked
  alertAllAircraft: boolean; // Alert for all aircraft, not just tracked
  refreshInterval: number; // Refresh interval in seconds (10-300)
}

export interface ApiStatus {
  status: 'success' | 'rate_limited' | 'cached' | 'error';
  message?: string;
  cachedAt?: number;
  cacheAgeSeconds?: number;
}

export interface OpenSkyResponse {
  time: number;
  states: unknown[][] | null; // OpenSky returns raw arrays
}

export type NotificationPermissionState = 'granted' | 'denied' | 'default';
