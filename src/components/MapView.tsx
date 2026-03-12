'use client';

import { memo, useEffect, useMemo } from 'react';
import { MapContainer, TileLayer, Marker, Popup, Circle, Polyline, useMap } from 'react-leaflet';
import L from 'leaflet';
import type { AircraftWithStatus, UserLocation, PositionHistory } from '@/types';

// User location icon
const userIcon = L.divIcon({
  className: 'user-marker',
  html: '<div style="width:16px;height:16px;background:#3b82f6;border-radius:50%;border:2px solid white;box-shadow:0 2px 4px rgba(0,0,0,0.3);"></div>',
  iconSize: [16, 16],
  iconAnchor: [8, 8],
});

// Aircraft icon factory - moved outside to prevent recreation
function makeIcon(inRange: boolean, isTracked: boolean, isSelected: boolean): L.DivIcon {
  const size = isSelected ? 36 : isTracked ? 28 : 22;
  const color = inRange ? '#ef4444' : isTracked ? '#22c55e' : '#3b82f6';
  const ring = isSelected ? 'border:3px solid #eab308;' : inRange ? 'border:3px solid #fca5a5;' : '';
  
  return L.divIcon({
    className: 'aircraft-icon',
    html: `<div style="width:${size}px;height:${size}px;${ring}border-radius:50%;background:${color};display:flex;align-items:center;justify-content:center;${inRange ? 'animation:pulse 1s infinite;' : ''}">
      <svg width="${size-8}" height="${size-8}" viewBox="0 0 24 24" fill="white"><path d="M12 2L9 12L3 14V16L9 15L12 22L15 15L21 16V14L15 12L12 2Z"/></svg>
    </div>`,
    iconSize: [size, size],
    iconAnchor: [size/2, size/2],
  });
}

// Map center updater - memoized
const MapCenter = memo(function MapCenter({ center }: { center: [number, number] | null }) {
  const map = useMap();
  useEffect(() => {
    if (center) map.flyTo(center, Math.max(map.getZoom(), 13), { duration: 0.8 });
  }, [center, map]);
  return null;
});

// Individual aircraft marker - memoized to prevent re-renders
const AircraftMarker = memo(function AircraftMarker({ 
  ac, 
  isSelected, 
  onAircraftClick 
}: { 
  ac: AircraftWithStatus; 
  isSelected: boolean; 
  onAircraftClick: (ac: AircraftWithStatus) => void;
}) {
  const icon = useMemo(
    () => makeIcon(ac.inRange, ac.isTracked !== false, isSelected),
    [ac.inRange, ac.isTracked, isSelected]
  );

  if (ac.latitude == null || ac.longitude == null) return null;

  return (
    <Marker 
      position={[ac.latitude, ac.longitude]}
      icon={icon}
      eventHandlers={{ click: () => onAircraftClick(ac) }}
    >
      <Popup>
        <div style={{ minWidth: '160px' }}>
          <strong style={{ fontSize: '15px' }}>{ac.tailNumber}</strong>
          {ac.isTracked !== false && <span style={{ marginLeft: '6px', fontSize: '10px', background: '#dbeafe', color: '#1d4ed8', padding: '2px 5px', borderRadius: '3px' }}>CP</span>}
          <div style={{ marginTop: '6px', fontSize: '12px' }}>
            <div><strong>Model:</strong> {ac.model}</div>
            <div><strong>Alt:</strong> {ac.altitude ? `${Math.round(ac.altitude).toLocaleString()} ft` : 'N/A'}</div>
            <div><strong>Speed:</strong> {ac.velocity ? `${Math.round(ac.velocity)} kts` : 'N/A'}</div>
            <div><strong>Dist:</strong> {ac.distance != null ? (ac.distance < 0.1 ? `${Math.round(ac.distance * 5280)} ft` : `${ac.distance.toFixed(1)} mi`) : 'N/A'}</div>
            <div><strong>Status:</strong> {ac.onGround ? 'On Ground' : 'In Air'}</div>
          </div>
          {ac.inRange && <div style={{ marginTop: '6px', padding: '3px', background: '#fee2e2', color: '#dc2626', borderRadius: '3px', textAlign: 'center', fontSize: '11px' }}>IN RANGE</div>}
          <button 
            style={{ marginTop: '6px', width: '100%', padding: '5px', background: '#3b82f6', color: 'white', border: 'none', borderRadius: '3px', cursor: 'pointer', fontSize: '11px' }}
            onClick={() => onAircraftClick(ac)}
          >
            {isSelected ? 'Deselect' : 'Select & Track'}
          </button>
        </div>
      </Popup>
    </Marker>
  );
}, (prev, next) => {
  // Custom comparison - only re-render if relevant props changed
  return (
    prev.ac.icao24 === next.ac.icao24 &&
    prev.ac.latitude === next.ac.latitude &&
    prev.ac.longitude === next.ac.longitude &&
    prev.ac.inRange === next.ac.inRange &&
    prev.isSelected === next.isSelected &&
    prev.ac.altitude === next.ac.altitude &&
    prev.ac.velocity === next.ac.velocity &&
    prev.ac.distance === next.ac.distance &&
    prev.ac.onGround === next.ac.onGround &&
    prev.onAircraftClick === next.onAircraftClick
  );
});

interface Props {
  userLocation: UserLocation | null;
  aircraft: AircraftWithStatus[];
  alertRadiusMiles: number;
  selectedAircraft: AircraftWithStatus | null;
  flightPath: { path: [number, number][] } | null;
  onAircraftClick: (ac: AircraftWithStatus) => void;
}

// Flight path component - memoized
const FlightPathLine = memo(function FlightPathLine({ path }: { path: [number, number][] }) {
  if (path.length < 2) return null;
  return (
    <Polyline positions={path} pathOptions={{ color: '#ef4444', weight: 3, opacity: 0.8 }} />
  );
});

function MapViewInner({ userLocation, aircraft, alertRadiusMiles, selectedAircraft, flightPath, onAircraftClick }: Props) {
  const radiusMeters = alertRadiusMiles * 1609.34;
  
  // Default to Columbus OH
  const center: [number, number] = userLocation 
    ? [userLocation.latitude, userLocation.longitude]
    : [39.9612, -82.9988];

  const selectedCenter = selectedAircraft?.latitude != null && selectedAircraft?.longitude != null
    ? [selectedAircraft.latitude, selectedAircraft.longitude] as [number, number]
    : null;

  // Only include aircraft with valid positions - memoized
  const visibleAircraft = useMemo(
    () => aircraft.filter(a => a.latitude != null && a.longitude != null),
    [aircraft]
  );

  // Memoize flight path data
  const flightPathData = useMemo(() => flightPath?.path || null, [flightPath]);

  return (
    <MapContainer center={center} zoom={11} className="h-full w-full rounded-lg" scrollWheelZoom>
      <TileLayer
        attribution='&copy; OpenStreetMap'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <MapCenter center={selectedCenter} />
      
      {userLocation && (
        <>
          <Marker position={[userLocation.latitude, userLocation.longitude]} icon={userIcon}>
            <Popup><strong>Your Location</strong></Popup>
          </Marker>
          <Circle 
            center={[userLocation.latitude, userLocation.longitude]} 
            radius={radiusMeters}
            pathOptions={{ color: '#3b82f6', fillColor: '#3b82f6', fillOpacity: 0.1, weight: 2, dashArray: '5,5' }}
          />
        </>
      )}

      {flightPathData && flightPathData.length >= 2 && (
        <FlightPathLine path={flightPathData} />
      )}

      {visibleAircraft.map(ac => (
        <AircraftMarker
          key={ac.icao24}
          ac={ac}
          isSelected={ac.icao24 === selectedAircraft?.icao24}
          onAircraftClick={onAircraftClick}
        />
      ))}
    </MapContainer>
  );
}

// Export memoized component
export default memo(MapViewInner);
