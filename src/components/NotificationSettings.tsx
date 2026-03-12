'use client';

import { useMemo, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Slider } from '@/components/ui/slider';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Bell, BellOff, MapPin, Volume2, VolumeX, Plane, Radar, Moon, Sun, AlertTriangle, CheckCircle, Clock } from 'lucide-react';
import type { AlertSettings, NotificationPermissionState } from '@/types';

function isSandboxed(): boolean {
  if (typeof window === 'undefined') return false;
  try { window.localStorage.getItem('test'); return false; }
  catch { return true; }
}

interface Props {
  settings: AlertSettings;
  onSettingsChange: (settings: AlertSettings) => void;
  notificationPermission: NotificationPermissionState;
  onRequestPermission: () => Promise<boolean>;
  darkMode: boolean;
  onDarkModeChange: (dark: boolean) => void;
}

export default function NotificationSettings({
  settings, onSettingsChange, notificationPermission, onRequestPermission, darkMode, onDarkModeChange,
}: Props) {
  const [isRequesting, setIsRequesting] = useState(false);
  const isSandboxedEnv = useMemo(() => isSandboxed(), []);

  const handleNotificationsToggle = async (enabled: boolean) => {
    if (enabled && notificationPermission !== 'granted') {
      setIsRequesting(true);
      const granted = await onRequestPermission();
      setIsRequesting(false);
      if (granted) onSettingsChange({ ...settings, notificationsEnabled: true });
    } else {
      onSettingsChange({ ...settings, notificationsEnabled: enabled });
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg flex items-center gap-2">
          {settings.notificationsEnabled ? <Bell className="h-5 w-5" /> : <BellOff className="h-5 w-5" />}
          Settings
        </CardTitle>
        <CardDescription>Configure alerts and display options</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Sandbox Warning */}
        {isSandboxedEnv && (
          <Alert className="border-amber-200 bg-amber-50 dark:bg-amber-950/30 py-2">
            <AlertTriangle className="h-3 w-3 text-amber-600" />
            <AlertDescription className="text-xs text-amber-700">
              Sandbox detected - in-app alerts will be used.
            </AlertDescription>
          </Alert>
        )}

        {/* Notification Status */}
        {notificationPermission === 'default' && !isSandboxedEnv && (
          <div className="flex items-center justify-between p-2 bg-amber-50 dark:bg-amber-950/30 rounded">
            <span className="text-xs text-amber-700">Enable notifications for alerts</span>
            <Button size="sm" variant="outline" onClick={async () => { setIsRequesting(true); await onRequestPermission(); setIsRequesting(false); }} disabled={isRequesting}>
              {isRequesting ? <div className="animate-spin rounded-full h-3 w-3 border-b-2" /> : <Bell className="h-3 w-3 mr-1" />}
              Enable
            </Button>
          </div>
        )}

        {notificationPermission === 'granted' && (
          <div className="flex items-center gap-2 p-2 bg-green-50 dark:bg-green-950/30 rounded">
            <CheckCircle className="h-3 w-3 text-green-600" />
            <span className="text-xs text-green-700">Notifications enabled</span>
          </div>
        )}

        {/* Dark Mode */}
        <div className="flex items-center justify-between">
          <Label className="flex items-center gap-2 text-sm">{darkMode ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}Dark Mode</Label>
          <Switch checked={darkMode} onCheckedChange={onDarkModeChange} />
        </div>

        {/* Enable Alerts */}
        <div className="flex items-center justify-between">
          <div>
            <Label className="text-sm">Enable Alerts</Label>
            <p className="text-xs text-muted-foreground">Alert when aircraft are nearby</p>
          </div>
          <Switch checked={settings.notificationsEnabled} onCheckedChange={handleNotificationsToggle} disabled={isRequesting} />
        </div>

        {/* Sound */}
        <div className="flex items-center justify-between">
          <Label className="flex items-center gap-2 text-sm">{settings.soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}Alert Sound</Label>
          <Switch checked={settings.soundEnabled} onCheckedChange={(v) => onSettingsChange({ ...settings, soundEnabled: v })} />
        </div>

        {/* Show All Aircraft */}
        <div className="flex items-center justify-between">
          <div>
            <Label className="flex items-center gap-2 text-sm"><Radar className="h-4 w-4" />Show All Aircraft</Label>
            <p className="text-xs text-muted-foreground">Display all aircraft, not just CP</p>
          </div>
          <Switch checked={settings.showAllAircraft} onCheckedChange={(v) => onSettingsChange({ ...settings, showAllAircraft: v })} />
        </div>

        {/* Alert All */}
        <div className="flex items-center justify-between">
          <div>
            <Label className="flex items-center gap-2 text-sm"><Plane className="h-4 w-4" />Alert All Aircraft</Label>
            <p className="text-xs text-muted-foreground">Alert for all, not just CP</p>
          </div>
          <Switch checked={settings.alertAllAircraft} onCheckedChange={(v) => onSettingsChange({ ...settings, alertAllAircraft: v })} disabled={!settings.showAllAircraft} />
        </div>

        {/* Refresh Interval */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <div>
              <Label className="flex items-center gap-2 text-sm"><Clock className="h-4 w-4" />Refresh Interval</Label>
              <p className="text-xs text-muted-foreground">How often to fetch data</p>
            </div>
            <Badge variant="secondary">{settings.refreshInterval}s</Badge>
          </div>
          <Slider value={[settings.refreshInterval]} onValueChange={([v]) => onSettingsChange({ ...settings, refreshInterval: v })} min={10} max={120} step={10} />
          <div className="flex justify-between text-xs text-muted-foreground"><span>10s</span><span>60s</span><span>120s</span></div>
        </div>

        {/* Radius */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label className="flex items-center gap-2 text-sm"><MapPin className="h-4 w-4" />Alert Radius</Label>
            <Badge variant="secondary">{settings.radiusMiles} mi</Badge>
          </div>
          <Slider value={[settings.radiusMiles]} onValueChange={([v]) => onSettingsChange({ ...settings, radiusMiles: v })} min={0.5} max={30} step={0.5} />
          <div className="flex justify-between text-xs text-muted-foreground"><span>0.5 mi</span><span>15 mi</span><span>30 mi</span></div>
        </div>

        {/* Status */}
        <div className="pt-2 border-t flex items-center gap-2 text-xs text-muted-foreground">
          <span>Status:</span>
          {settings.notificationsEnabled ? <Badge variant="default" className="bg-green-500 text-xs">Active</Badge> : <Badge variant="secondary" className="text-xs">Disabled</Badge>}
          {settings.showAllAircraft && <Badge variant="outline" className="text-xs">All Aircraft</Badge>}
        </div>
      </CardContent>
    </Card>
  );
}
