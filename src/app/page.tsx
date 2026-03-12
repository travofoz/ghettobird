'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import dynamic from 'next/dynamic';
import Header from '@/components/Header';
import NotificationSettings from '@/components/NotificationSettings';
import WelcomeModal from '@/components/WelcomeModal';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert, AlertTitle } from '@/components/ui/alert';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { AlertCircle, Settings, Wifi, WifiOff, Route, Trash2, X, Plane, Shield, RefreshCw } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import type { AircraftWithStatus, UserLocation, AlertSettings, NotificationPermissionState, PositionHistory, ApiStatus } from '@/types';

const MapView = dynamic(() => import('@/components/MapView'), { ssr: false });

const HISTORY_KEY = 'aircraftHistory';
const SETTINGS_KEY = 'aircraftTrackerSettings';
const DARK_KEY = 'darkMode';
const MAX_POINTS = 100;

const storage = {
  get: (key: string): string | null => {
    try { return typeof window !== 'undefined' && window.localStorage ? localStorage.getItem(key) : null; }
    catch { return null; }
  },
  set: (key: string, val: string) => {
    try { if (typeof window !== 'undefined' && window.localStorage) localStorage.setItem(key, val); }
    catch { }
  },
  remove: (key: string) => {
    try { if (typeof window !== 'undefined' && window.localStorage) localStorage.removeItem(key); }
    catch { }
  },
};

const DEFAULT_SETTINGS: AlertSettings = {
  radiusMiles: 2,
  notificationsEnabled: false,
  soundEnabled: true,
  showAllAircraft: false,
  alertAllAircraft: false,
  refreshInterval: 30, // 30 seconds default
};

function loadSettings(): AlertSettings {
  try {
    const stored = storage.get(SETTINGS_KEY);
    if (stored) {
      const parsed = JSON.parse(stored);
      return { ...DEFAULT_SETTINGS, ...parsed };
    }
  } catch { }
  return DEFAULT_SETTINGS;
}

async function fetchAircraft(lat: number | null, lon: number | null, radius: number, showAll: boolean) {
  const params = new URLSearchParams();
  if (lat !== null) params.set('lat', lat.toString());
  if (lon !== null) params.set('lon', lon.toString());
  params.set('radius', radius.toString());
  params.set('showAll', showAll.toString());
  const res = await fetch(`/api/aircraft?${params}`);
  return res.json();
}

function formatDist(miles: number): string {
  if (miles < 0.1) return `${Math.round(miles * 5280)} ft`;
  if (miles < 1) return `${miles.toFixed(2)} mi`;
  return `${miles.toFixed(1)} mi`;
}

export default function Dashboard() {
  const [settings, setSettingsState] = useState<AlertSettings>(loadSettings);
  const [darkMode, setDarkModeState] = useState(() => {
    if (typeof window === 'undefined') return false;
    const dm = storage.get(DARK_KEY) === 'true';
    if (dm) document.documentElement.classList.add('dark');
    return dm;
  });
  const [userLocation, setUserLocation] = useState<UserLocation | null>(null);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [notificationPermission, setNotificationPermission] = useState<NotificationPermissionState>(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) return 'default';
    try { return Notification.permission as NotificationPermissionState; } catch { return 'default'; }
  });
  const [aircraftHistory, setAircraftHistory] = useState<Map<string, PositionHistory[]>>(new Map());
  const [showFlightPaths, setShowFlightPaths] = useState(true);
  const [isOnline, setIsOnline] = useState(true);
  const [selectedAircraft, setSelectedAircraft] = useState<AircraftWithStatus | null>(null);
  const [inAppAlert, setInAppAlert] = useState<AircraftWithStatus | null>(null);

  const queryClient = useQueryClient();

  // Online status
  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => { window.removeEventListener('online', onOnline); window.removeEventListener('offline', onOffline); };
  }, []);

  // Geolocation
  useEffect(() => {
    if (!navigator.geolocation) {
      setTimeout(() => setLocationError('Geolocation not supported'), 0);
      return;
    }
    const id = navigator.geolocation.watchPosition(
      pos => {
        setUserLocation({ latitude: pos.coords.latitude, longitude: pos.coords.longitude, accuracy: pos.coords.accuracy });
        setLocationError(null);
      },
      () => setTimeout(() => setLocationError('Could not get location'), 0),
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 }
    );
    return () => navigator.geolocation.clearWatch(id);
  }, []);

  // Query with configurable refresh interval
  const { data, isError, error, isLoading } = useQuery({
    queryKey: ['aircraft', userLocation?.latitude, userLocation?.longitude, settings.radiusMiles, settings.showAllAircraft],
    queryFn: () => fetchAircraft(userLocation?.latitude ?? null, userLocation?.longitude ?? null, settings.radiusMiles, settings.showAllAircraft),
    refetchInterval: settings.refreshInterval * 1000,
    staleTime: settings.refreshInterval * 1000 - 1000,
    gcTime: 60000,
    placeholderData: (prev) => prev,
  });

  // API status from response
  const apiStatus: ApiStatus = useMemo(() => data?.api || { status: 'error' }, [data?.api]);

  // Update history
  useEffect(() => {
    const aircraft = data?.aircraft;
    if (!aircraft?.length) return;
    const now = Date.now();
    const rafId = requestAnimationFrame(() => {
      setAircraftHistory(prev => {
        const next = new Map(prev);
        let changed = false;
        aircraft.forEach(ac => {
          if (ac.latitude !== null && ac.longitude !== null) {
            const existing = next.get(ac.icao24) || [];
            const last = existing[existing.length - 1];
            if (!last || Math.abs(last.latitude - ac.latitude) > 0.0001 || Math.abs(last.longitude - ac.longitude) > 0.0001 || now - last.timestamp > 30000) {
              next.set(ac.icao24, [...existing, { latitude: ac.latitude, longitude: ac.longitude, altitude: ac.altitude, timestamp: now }].slice(-MAX_POINTS));
              changed = true;
            }
          }
        });
        if (changed) storage.set(HISTORY_KEY, JSON.stringify(Object.fromEntries(next)));
        return changed ? next : prev;
      });
    });
    return () => cancelAnimationFrame(rafId);
  }, [data?.aircraft]);

  // Aircraft with history
  const aircraft = useMemo(() => {
    const raw = data?.aircraft;
    if (!raw) return [];
    return raw.map(a => ({ ...a, history: aircraftHistory.get(a.icao24) || [] }));
  }, [data?.aircraft, aircraftHistory]);

  // Separate CP and other aircraft
  const { cpAircraft, otherAircraft } = useMemo(() => {
    const cp: AircraftWithStatus[] = [];
    const other: AircraftWithStatus[] = [];
    aircraft.forEach(ac => {
      if (ac.isTracked !== false) cp.push(ac);
      else other.push(ac);
    });
    return { cpAircraft: cp, otherAircraft: other };
  }, [aircraft]);

  // Stats
  const stats = useMemo(() => {
    const inRange = aircraft.filter(a => a.inRange).length;
    const cpDetected = cpAircraft.length;
    const cpInAir = cpAircraft.filter(a => !a.onGround && a.latitude !== null).length;
    const cpWithPos = cpAircraft.filter(a => a.latitude !== null).length;
    return { inRange, cpDetected, cpInAir, cpWithPos };
  }, [aircraft, cpAircraft]);

  // Alerts
  useEffect(() => {
    if (!settings.notificationsEnabled || !aircraft.length) return;
    const alerted = new Set<string>();
    aircraft.forEach(ac => {
      if (ac.inRange && (settings.alertAllAircraft || ac.isTracked !== false) && !alerted.has(ac.icao24)) {
        if (notificationPermission === 'granted' && 'Notification' in window) {
          try { new Notification(ac.isTracked !== false ? 'CP Helicopter!' : 'Aircraft!', { body: `${ac.tailNumber} is ${ac.distance ? formatDist(ac.distance) : 'nearby'}` }); }
          catch { setInAppAlert(ac); }
        } else {
          setInAppAlert(ac);
        }
        alerted.add(ac.icao24);
      }
    });
  }, [aircraft, settings.alertAllAircraft, settings.notificationsEnabled, notificationPermission]);

  const handleSettingsChange = useCallback((s: AlertSettings) => {
    setSettingsState(s);
    storage.set(SETTINGS_KEY, JSON.stringify(s));
  }, []);

  const handleDarkModeChange = useCallback((d: boolean) => {
    setDarkModeState(d);
    storage.set(DARK_KEY, String(d));
    document.documentElement.classList.toggle('dark', d);
  }, []);

  const requestNotificationPermission = useCallback(async (): Promise<boolean> => {
    if (!('Notification' in window)) return false;
    try {
      const perm = await Notification.requestPermission();
      setNotificationPermission(perm as NotificationPermissionState);
      return perm === 'granted';
    } catch { return false; }
  }, []);

  const handleRefresh = useCallback(() => queryClient.invalidateQueries({ queryKey: ['aircraft'] }), [queryClient]);
  const handleAircraftClick = useCallback((ac: AircraftWithStatus) => {
    setSelectedAircraft(prev => prev?.icao24 === ac.icao24 ? null : ac);
  }, []);
  const handleClearHistory = useCallback(() => {
    setAircraftHistory(new Map());
    storage.remove(HISTORY_KEY);
  }, []);

  const historyPoints = aircraftHistory.get(selectedAircraft?.icao24 || '')?.length ?? 0;
  const flightPath = useMemo(() => {
    if (!showFlightPaths || !selectedAircraft) return null;
    const history = aircraftHistory.get(selectedAircraft.icao24);
    if (!history || history.length < 2) return null;
    return { path: [...history].sort((a, b) => a.timestamp - b.timestamp).map(h => [h.latitude, h.longitude] as [number, number]) };
  }, [showFlightPaths, selectedAircraft, aircraftHistory]);

  // API status badge
  const apiStatusBadge = useMemo(() => {
    switch (apiStatus.status) {
      case 'success': return <Badge className="bg-green-500 text-xs">Live</Badge>;
      case 'cached': return <Badge variant="secondary" className="text-xs">Cached ({apiStatus.cacheAgeSeconds}s)</Badge>;
      case 'rate_limited': return <Badge variant="destructive" className="text-xs">Rate Limited</Badge>;
      case 'error': return <Badge variant="destructive" className="text-xs">Error</Badge>;
      default: return null;
    }
  }, [apiStatus]);

  return (
    <div className="min-h-screen bg-background">
      {/* Modal with higher z-index */}
      <div className="z-[100]">
        <WelcomeModal onRequestPermission={requestNotificationPermission} onSkip={() => {}} />
      </div>

      {inAppAlert && (
        <div className="fixed top-0 left-0 right-0 z-50 h-12 bg-red-600 text-white shadow-lg">
          <div className="container mx-auto px-4 h-full flex items-center justify-between">
            <div className="flex items-center gap-3">
              <AlertCircle className="h-5 w-5 animate-pulse" />
              <span className="font-bold text-sm">{inAppAlert.isTracked !== false ? 'CP!' : 'Aircraft!'}</span>
              <span className="text-sm hidden sm:inline">{inAppAlert.tailNumber}</span>
            </div>
            <Button variant="ghost" size="sm" className="text-white h-8 w-8 p-0" onClick={() => setInAppAlert(null)}><X className="h-4 w-4" /></Button>
          </div>
        </div>
      )}

      <Header lastUpdate={data?.timestamp ? new Date(data.timestamp) : null} isLoading={false} onRefresh={handleRefresh} userLocation={userLocation} locationError={locationError} />

      <main className="container mx-auto px-4 py-4">
        <div className="h-10 mb-4">
          {!isOnline && <Alert variant="destructive" className="h-10 py-2"><WifiOff className="h-4 w-4" /><AlertTitle className="text-sm">Offline</AlertTitle></Alert>}
          {locationError && <Alert variant="destructive" className="h-10 py-2"><AlertCircle className="h-4 w-4" /><AlertTitle className="text-sm">{locationError}</AlertTitle></Alert>}
          {isError && <Alert variant="destructive" className="h-10 py-2"><AlertCircle className="h-4 w-4" /><AlertTitle className="text-sm">{(error as Error)?.message}</AlertTitle></Alert>}
        </div>

        {/* Stats with API status */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4">
          <Card><CardContent className="p-3"><div className="text-xs text-muted-foreground">In Range</div><div className="text-xl font-bold text-red-500">{stats.inRange}</div></CardContent></Card>
          <Card><CardContent className="p-3"><div className="text-xs text-muted-foreground">CP Helicopters</div><div className="text-xl font-bold">{stats.cpWithPos} / 6</div><div className="text-xs text-muted-foreground">{stats.cpInAir} flying</div></CardContent></Card>
          <Card><CardContent className="p-3"><div className="text-xs text-muted-foreground flex items-center gap-1"><RefreshCw className="h-3 w-3" />Refresh</div><div className="text-xl font-bold">{settings.refreshInterval}s</div></CardContent></Card>
          <Card><CardContent className="p-3"><div className="text-xs text-muted-foreground">API Status</div><div className="mt-1">{apiStatusBadge}</div></CardContent></Card>
        </div>

        {selectedAircraft && (
          <Card className="mb-4 border-2 border-primary">
            <CardContent className="p-3">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-2">
                  <div className={`w-3 h-3 rounded-full ${selectedAircraft.inRange ? 'bg-red-500 animate-pulse' : selectedAircraft.isTracked !== false ? 'bg-green-500' : 'bg-blue-500'}`} />
                  <span className="font-bold">{selectedAircraft.tailNumber}</span>
                  {selectedAircraft.isTracked !== false && <Badge variant="outline" className="text-xs"><Shield className="h-3 w-3 mr-1" />CP</Badge>}
                  <Badge variant={selectedAircraft.onGround ? "secondary" : "default"} className="text-xs">{selectedAircraft.onGround ? 'Ground' : 'Air'}</Badge>
                </div>
                <Button variant="outline" size="sm" onClick={() => setSelectedAircraft(null)}><X className="h-3 w-3 mr-1" />Close</Button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-2 text-sm">
                <div><span className="text-muted-foreground">Alt:</span> <span className="font-medium">{selectedAircraft.altitude ? `${Math.round(selectedAircraft.altitude).toLocaleString()} ft` : 'N/A'}</span></div>
                <div><span className="text-muted-foreground">Speed:</span> <span className="font-medium">{selectedAircraft.velocity ? `${Math.round(selectedAircraft.velocity)} kts` : 'N/A'}</span></div>
                <div><span className="text-muted-foreground">Dist:</span> <span className="font-medium">{selectedAircraft.distance ? formatDist(selectedAircraft.distance) : 'N/A'}</span></div>
                <div><span className="text-muted-foreground">Track:</span> <span className="font-medium">{historyPoints} pts</span></div>
              </div>
            </CardContent>
          </Card>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2 h-[400px] lg:h-[500px]">
            <Card className="h-full overflow-hidden">
              <MapView userLocation={userLocation} aircraft={aircraft} alertRadiusMiles={settings.radiusMiles} selectedAircraft={selectedAircraft} flightPath={flightPath} onAircraftClick={handleAircraftClick} />
            </Card>
          </div>

          <div className="space-y-4">
            {/* CP Aircraft List */}
            <Card className="h-[280px]">
              <CardHeader className="pb-2 pt-3 px-4">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-base flex items-center gap-2"><Shield className="h-4 w-4" />Columbus Police ({cpAircraft.length})</CardTitle>
                  {stats.inRange > 0 && <Badge variant="destructive" className="text-xs">{stats.inRange} IN RANGE</Badge>}
                </div>
              </CardHeader>
              <CardContent className="p-0 px-4 pb-3">
                <ScrollArea className="h-[180px]">
                  {isLoading && cpAircraft.length === 0 ? (
                    <div className="text-center py-6 text-muted-foreground text-sm">Connecting...</div>
                  ) : cpAircraft.length === 0 ? (
                    <div className="text-center py-6 text-muted-foreground text-sm">No data</div>
                  ) : (
                    <div className="space-y-1">
                      {cpAircraft.map(ac => {
                        const isSelected = ac.icao24 === selectedAircraft?.icao24;
                        const hasPos = ac.latitude !== null;
                        return (
                          <div key={ac.icao24} onClick={() => handleAircraftClick(ac)} className={`p-2 rounded cursor-pointer transition-colors ${isSelected ? 'bg-primary/10 border border-primary' : ac.inRange ? 'bg-red-50 dark:bg-red-950/30 border border-red-200' : 'bg-muted/50 hover:bg-muted'}`}>
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-2">
                                <div className={`w-2 h-2 rounded-full ${ac.inRange ? 'bg-red-500 animate-pulse' : !hasPos ? 'bg-gray-400' : ac.onGround ? 'bg-yellow-500' : 'bg-green-500'}`} />
                                <span className="font-medium text-sm">{ac.tailNumber}</span>
                                <Badge variant={hasPos ? (ac.onGround ? "secondary" : "outline") : "outline"} className="text-xs">{!hasPos ? 'No Data' : ac.onGround ? 'Ground' : 'Air'}</Badge>
                              </div>
                              {ac.inRange && <span className="text-xs text-red-500 font-medium">{formatDist(ac.distance || 0)}</span>}
                            </div>
                            <div className="text-xs text-muted-foreground mt-1 flex gap-3">
                              <span>{ac.model}</span>
                              {hasPos && <><span>{ac.altitude ? `${Math.round(ac.altitude)} ft` : 'N/A'}</span><span>{ac.distance != null ? formatDist(ac.distance) : ''}</span></>}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </ScrollArea>
              </CardContent>
            </Card>

            {/* Other Aircraft */}
            {settings.showAllAircraft && otherAircraft.length > 0 && (
              <Card className="h-[150px]">
                <CardHeader className="pb-2 pt-3 px-4">
                  <CardTitle className="text-base flex items-center gap-2"><Plane className="h-4 w-4" />Other ({otherAircraft.length})</CardTitle>
                </CardHeader>
                <CardContent className="p-0 px-4 pb-3">
                  <ScrollArea className="h-[80px]">
                    <div className="space-y-1">
                      {otherAircraft.map(ac => (
                        <div key={ac.icao24} onClick={() => handleAircraftClick(ac)} className={`p-2 rounded cursor-pointer ${ac.icao24 === selectedAircraft?.icao24 ? 'bg-primary/10 border border-primary' : 'bg-muted/50 hover:bg-muted'}`}>
                          <div className="flex items-center gap-2">
                            <div className={`w-2 h-2 rounded-full ${ac.inRange ? 'bg-red-500' : 'bg-blue-500'}`} />
                            <span className="text-sm font-medium">{ac.tailNumber}</span>
                            {ac.inRange && <span className="text-xs text-red-500">{formatDist(ac.distance || 0)}</span>}
                          </div>
                        </div>
                      ))}
                    </div>
                  </ScrollArea>
                </CardContent>
              </Card>
            )}

            {/* Mobile Settings */}
            <div className="lg:hidden">
              <NotificationSettings settings={settings} onSettingsChange={handleSettingsChange} notificationPermission={notificationPermission} onRequestPermission={requestNotificationPermission} darkMode={darkMode} onDarkModeChange={handleDarkModeChange} />
              <Card className="mt-3">
                <CardContent className="p-3 space-y-3">
                  <div className="flex items-center justify-between">
                    <Label className="flex items-center gap-2 text-sm"><Route className="h-4 w-4" />Flight Paths</Label>
                    <Switch checked={showFlightPaths} onCheckedChange={setShowFlightPaths} />
                  </div>
                  <Button variant="outline" size="sm" onClick={handleClearHistory} className="w-full"><Trash2 className="h-4 w-4 mr-2" />Clear History</Button>
                </CardContent>
              </Card>
            </div>
          </div>
        </div>

        {/* Desktop Settings */}
        <div className="hidden lg:block fixed bottom-6 right-6">
          <Sheet>
            <SheetTrigger asChild><Button size="lg" className="rounded-full shadow-lg"><Settings className="h-5 w-5 mr-2" />Settings</Button></SheetTrigger>
            <SheetContent className="overflow-y-auto max-h-[90vh]">
              <SheetHeader><SheetTitle>Settings</SheetTitle></SheetHeader>
              <div className="mt-4 space-y-4">
                <NotificationSettings settings={settings} onSettingsChange={handleSettingsChange} notificationPermission={notificationPermission} onRequestPermission={requestNotificationPermission} darkMode={darkMode} onDarkModeChange={handleDarkModeChange} />
                <Card>
                  <CardContent className="p-3 space-y-3">
                    <div className="flex items-center justify-between">
                      <Label className="flex items-center gap-2 text-sm"><Route className="h-4 w-4" />Flight Paths</Label>
                      <Switch checked={showFlightPaths} onCheckedChange={setShowFlightPaths} />
                    </div>
                    <Button variant="outline" size="sm" onClick={handleClearHistory} className="w-full"><Trash2 className="h-4 w-4 mr-2" />Clear History</Button>
                  </CardContent>
                </Card>
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </main>
    </div>
  );
}
