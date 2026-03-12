'use client';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Plane, MapPin, ArrowUp, Gauge, AlertTriangle, Shield } from 'lucide-react';
import type { AircraftWithStatus } from '@/types';

function formatDist(miles: number): string {
  if (miles < 0.1) return `${Math.round(miles * 5280)} ft`;
  if (miles < 1) return `${miles.toFixed(2)} mi`;
  return `${miles.toFixed(1)} mi`;
}

interface Props {
  aircraft: AircraftWithStatus[];
  onAircraftClick: (aircraft: AircraftWithStatus) => void;
  showAllAircraft?: boolean;
  selectedAircraft?: AircraftWithStatus | null;
}

export default function AircraftList({ aircraft, onAircraftClick, showAllAircraft, selectedAircraft }: Props) {
  // Sort: selected first, then tracked, then in-range, then by distance
  const sorted = [...aircraft].sort((a, b) => {
    if (a.icao24 === selectedAircraft?.icao24) return -1;
    if (b.icao24 === selectedAircraft?.icao24) return 1;
    const aTracked = a.isTracked !== false ? 0 : 1;
    const bTracked = b.isTracked !== false ? 0 : 1;
    if (aTracked !== bTracked) return aTracked - bTracked;
    if (a.inRange && !b.inRange) return -1;
    if (!a.inRange && b.inRange) return 1;
    if (a.distance === null) return 1;
    if (b.distance === null) return -1;
    return a.distance - b.distance;
  });

  const inRangeCount = aircraft.filter(a => a.inRange).length;
  const trackedInRange = aircraft.filter(a => a.inRange && a.isTracked !== false).length;
  const trackedDetected = aircraft.filter(a => a.isTracked !== false && a.latitude !== null).length;

  return (
    <Card className="h-full">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="text-lg flex items-center gap-2">
            <Plane className="h-5 w-5" />
            {showAllAircraft ? 'All Aircraft' : 'Columbus Police'}
          </CardTitle>
          {inRangeCount > 0 && (
            <Badge variant="destructive" className="animate-pulse">
              {trackedInRange > 0 && `${trackedInRange} CP `}
              {inRangeCount} IN RANGE
            </Badge>
          )}
        </div>
      </CardHeader>
      <CardContent className="p-0">
        <ScrollArea className="h-[400px] px-6 pb-4">
          {sorted.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              <Plane className="h-12 w-12 mx-auto mb-3 opacity-30" />
              <p className="text-lg font-medium">No aircraft detected</p>
              <p className="text-sm mt-1">{showAllAircraft ? 'No aircraft in the area' : 'No Columbus Police helicopters detected'}</p>
              <p className="text-xs mt-2">Aircraft appear here when detected</p>
            </div>
          ) : (
            <div className="space-y-2">
              {sorted.map(ac => {
                const isTracked = ac.isTracked !== false;
                const isSelected = ac.icao24 === selectedAircraft?.icao24;
                return (
                  <div
                    key={ac.icao24}
                    onClick={() => onAircraftClick(ac)}
                    className={`p-3 rounded-lg cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-primary/10 border-2 border-primary'
                        : ac.inRange
                        ? 'bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800'
                        : !isTracked
                        ? 'bg-slate-50 dark:bg-slate-950/30 hover:bg-slate-100'
                        : 'bg-muted/50 hover:bg-muted'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <div className="flex items-center gap-2">
                        <div className={`w-2.5 h-2.5 rounded-full ${ac.inRange ? 'bg-red-500 animate-pulse' : isTracked && ac.latitude ? 'bg-green-500' : ac.latitude ? 'bg-blue-500' : 'bg-gray-400'}`} />
                        <span className="font-semibold">{ac.tailNumber}</span>
                        {isTracked && <Badge variant="outline" className="text-xs"><Shield className="h-3 w-3 mr-1" />CP</Badge>}
                        <Badge variant="outline" className="text-xs">{ac.model}</Badge>
                      </div>
                      {isSelected && <Badge className="text-xs">Selected</Badge>}
                      {ac.inRange && !isSelected && <AlertTriangle className="h-4 w-4 text-red-500 animate-pulse" />}
                    </div>
                    <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm text-muted-foreground">
                      <div className="flex items-center gap-1"><MapPin className="h-3 w-3" />{ac.distance != null ? formatDist(ac.distance) : 'No pos'}</div>
                      <div className="flex items-center gap-1"><ArrowUp className="h-3 w-3" />{ac.altitude ? `${Math.round(ac.altitude).toLocaleString()} ft` : 'N/A'}</div>
                      <div className="flex items-center gap-1"><Gauge className="h-3 w-3" />{ac.velocity ? `${Math.round(ac.velocity)} kts` : 'N/A'}</div>
                      <div>{ac.onGround ? 'Ground' : 'Air'}</div>
                    </div>
                    {ac.inRange && <Badge variant="destructive" className="mt-2 text-xs">⚠️ WITHIN {formatDist(ac.distance || 0)}</Badge>}
                  </div>
                );
              })}
            </div>
          )}
        </ScrollArea>
      </CardContent>
    </Card>
  );
}
