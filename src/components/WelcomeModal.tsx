'use client';

import { useState, useMemo } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Bell, MapPin, Shield, AlertTriangle, CheckCircle } from 'lucide-react';

interface WelcomeModalProps {
  onRequestPermission: () => Promise<boolean>;
  onSkip: () => void;
}

// Check sandbox
function checkSandboxed(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    window.localStorage.getItem('test');
    return false;
  } catch {
    return true;
  }
}

// Check notification support
function checkNotificationSupport(): { supported: boolean; reason: string } {
  if (typeof window === 'undefined') return { supported: false, reason: 'Server rendering' };
  if (!('Notification' in window)) return { supported: false, reason: 'Not supported' };
  try {
    const perm = Notification.permission;
    if (perm === 'denied') return { supported: false, reason: 'Blocked' };
    return { supported: true, reason: '' };
  } catch {
    return { supported: false, reason: 'Sandboxed' };
  }
}

// Storage helpers
function safeGet(key: string): string | null {
  try { return typeof window !== 'undefined' ? localStorage.getItem(key) : null; }
  catch { return null; }
}
function safeSet(key: string, val: string) {
  try { if (typeof window !== 'undefined') localStorage.setItem(key, val); }
  catch { }
}

export default function WelcomeModal({ onRequestPermission, onSkip }: WelcomeModalProps) {
  const [isLoading, setIsLoading] = useState(false);
  const [permissionResult, setPermissionResult] = useState<'none' | 'granted' | 'denied' | 'sandboxed'>('none');

  const isSandboxedEnv = useMemo(() => checkSandboxed(), []);
  const notificationSupport = useMemo(() => checkNotificationSupport(), []);

  const [isOpen, setIsOpen] = useState(() => {
    if (typeof window === 'undefined') return false;
    return !safeGet('hasSeenWelcome');
  });

  const closeModal = () => {
    safeSet('hasSeenWelcome', 'true');
    setIsOpen(false);
    onSkip();
  };

  const handleEnableNotifications = async () => {
    setIsLoading(true);
    try {
      const granted = await onRequestPermission();
      if (granted) {
        safeSet('hasSeenWelcome', 'true');
        safeSet('notificationsEnabled', 'true');
        setPermissionResult('granted');
        setTimeout(() => {
          setIsOpen(false);
          onSkip();
        }, 800);
      } else {
        setPermissionResult(isSandboxedEnv ? 'sandboxed' : 'denied');
      }
    } catch {
      setPermissionResult('denied');
    } finally {
      setIsLoading(false);
    }
  };

  // Handle X button click
  const handleDismiss = () => {
    closeModal();
  };

  // Handle dialog close (clicking outside)
  const handleOpenChange = (open: boolean) => {
    if (!open) closeModal();
  };

  if (!isOpen) return null;

  return (
    <Dialog open={isOpen} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-[340px] max-h-[80vh] p-0 gap-0">
        <DialogHeader className="p-4 pb-2">
          <div className="flex items-center justify-between">
            <DialogTitle className="flex items-center gap-2 text-lg">
              <Bell className="h-5 w-5 text-primary" />
              Notifications
            </DialogTitle>
            <Button variant="ghost" size="sm" className="h-6 w-6 p-0" onClick={handleDismiss}>
              <span className="sr-only">Close</span>×
            </Button>
          </div>
          <DialogDescription className="text-sm">
            Get alerts when CP helicopters are nearby
          </DialogDescription>
        </DialogHeader>

        <ScrollArea className="max-h-[40vh]">
          <div className="space-y-2 p-4 pt-2">
            {/* Sandbox warning */}
            {isSandboxedEnv && (
              <Alert className="border-amber-200 bg-amber-50 dark:bg-amber-950/30 py-2">
                <AlertTriangle className="h-3 w-3 text-amber-600" />
                <AlertDescription className="text-xs text-amber-700 dark:text-amber-400">
                  Sandbox detected - in-app alerts will be used.
                </AlertDescription>
              </Alert>
            )}

            {/* Results */}
            {permissionResult === 'granted' && (
              <Alert className="border-green-200 bg-green-50 dark:bg-green-950/30 py-2">
                <CheckCircle className="h-3 w-3 text-green-600" />
                <AlertDescription className="text-xs text-green-700">Enabled!</AlertDescription>
              </Alert>
            )}

            {permissionResult === 'denied' && !isSandboxedEnv && (
              <Alert variant="destructive" className="py-2">
                <AlertDescription className="text-xs">Blocked - check browser settings.</AlertDescription>
              </Alert>
            )}

            <div className="flex items-center gap-2 p-2 bg-muted rounded text-sm">
              <MapPin className="h-4 w-4 text-primary" />
              <span>Alerts within your radius</span>
            </div>
            <div className="flex items-center gap-2 p-2 bg-muted rounded text-sm">
              <Shield className="h-4 w-4 text-primary" />
              <span>Privacy first - local only</span>
            </div>
          </div>
        </ScrollArea>

        <DialogFooter className="p-4 pt-2 gap-2 flex-row">
          <Button variant="outline" onClick={handleDismiss} className="flex-1 h-9" disabled={isLoading}>
            Skip
          </Button>
          <Button onClick={handleEnableNotifications} className="flex-1 h-9" disabled={isLoading || permissionResult === 'granted'}>
            {isLoading ? (
              <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white" />
            ) : permissionResult === 'granted' ? (
              <>
                <CheckCircle className="h-4 w-4 mr-1" />
                Done
              </>
            ) : (
              <>
                <Bell className="h-4 w-4 mr-1" />
                Enable
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
