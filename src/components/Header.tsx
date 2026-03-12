'use client';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Plane, Radio, RefreshCw, MapPin } from 'lucide-react';

interface HeaderProps {
  lastUpdate: Date | null;
  isLoading: boolean;
  onRefresh: () => void;
  userLocation: { latitude: number; longitude: number } | null;
  locationError: string | null;
}

export default function Header({
  lastUpdate,
  isLoading,
  onRefresh,
  userLocation,
  locationError,
}: HeaderProps) {
  const formatTime = (date: Date) => {
    return date.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  };

  return (
    <header className="bg-card border-b">
      <div className="container mx-auto px-4 py-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          {/* Title and Logo */}
          <div className="flex items-center gap-3">
            <div className="p-2 bg-primary/10 rounded-lg">
              <Plane className="h-6 w-6 text-primary" />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight">Helicopter Tracker</h1>
              <p className="text-sm text-muted-foreground">
                Columbus Police Helicopter Monitoring
              </p>
            </div>
          </div>

          {/* Status and Actions */}
          <div className="flex items-center gap-4">
            {/* Location Status */}
            <div className="flex items-center gap-2">
              <MapPin className={`h-4 w-4 ${userLocation ? 'text-green-500' : locationError ? 'text-red-500' : 'text-amber-500'}`} />
              <span className="text-sm text-muted-foreground">
                {userLocation ? 'Location active' : locationError ? 'Location denied' : 'Locating...'}
              </span>
            </div>

            {/* Data Source */}
            <Badge variant="outline" className="hidden sm:flex items-center gap-1">
              <Radio className="h-3 w-3" />
              OpenSky Network
            </Badge>

            {/* Last Update */}
            {lastUpdate && (
              <div className="text-sm text-muted-foreground hidden sm:block">
                Updated: {formatTime(lastUpdate)}
              </div>
            )}

            {/* Refresh Button */}
            <Button
              variant="outline"
              size="icon"
              onClick={onRefresh}
              disabled={isLoading}
              className="relative"
            >
              <RefreshCw className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} />
            </Button>
          </div>
        </div>
      </div>
    </header>
  );
}
