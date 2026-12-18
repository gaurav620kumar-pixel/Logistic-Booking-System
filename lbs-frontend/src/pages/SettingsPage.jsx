
import {
  useCallback,
  useEffect,
  useRef,
  useState
} from 'react';

import { useApp } from '@/contexts/AppContext';
import { useAuth } from '@/contexts/AuthContext';
import { api } from '@/lib/api';

import {
  Card,
  CardContent,
  CardHeader,
  CardTitle
} from '@/components/ui/card';

import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

import {
  Settings,
  Clock,
  Bell,
  Building2,
  RefreshCw,
  Loader2,
  AlertCircle
} from 'lucide-react';

import { toast } from 'sonner';

const SYSTEM_NAME = 'JIMS Logistics Booking System';

function isValidTimeSlot(slot) {
  return (
    slot &&
    typeof slot.id === 'string' &&
    slot.id.trim().length > 0 &&
    typeof slot.label === 'string' &&
    slot.label.trim().length > 0 &&
    typeof slot.startTime === 'string' &&
    typeof slot.endTime === 'string'
  );
}

export default function SettingsPage() {

  const { user, isAuthenticated } = useAuth();

  if (!isAuthenticated || !user) {
    return null;
  }

  return (
    <SettingsContent
      key={`${user.id}:${user.role}`}
      user={user}
    />
  );
}

function SettingsContent({ user }) {

  const {
    venues,
    notifications,
    markAllRead
  } = useApp();

  const [timeSlots, setTimeSlots] = useState([]);
  const [slotsLoading, setSlotsLoading] = useState(true);
  const [slotsError, setSlotsError] = useState('');

  const [markingRead, setMarkingRead] = useState(false);

  const requestVersion = useRef(0);
  const markReadLock = useRef(false);
  const mounted = useRef(false);

  // Load time slots from the authenticated backend API.
  const loadTimeSlots = useCallback(async () => {

    const version = ++requestVersion.current;

    setSlotsLoading(true);
    setSlotsError('');

    try {

      const result = await api.get('/timeslots');

      if (
        !mounted.current ||
        version !== requestVersion.current
      ) {
        return;
      }

      if (
        !Array.isArray(result) ||
        !result.every(isValidTimeSlot)
      ) {
        throw new Error('Invalid time slot response');
      }

      const ids = new Set(result.map(slot => slot.id));

      if (ids.size !== result.length) {
        throw new Error('Duplicate time slot IDs');
      }

      const sortedSlots = [...result].sort(
        (a, b) =>
          a.startTime.localeCompare(b.startTime) ||
          a.id.localeCompare(b.id)
      );

      setTimeSlots(sortedSlots);

    } catch {

      if (
        !mounted.current ||
        version !== requestVersion.current
      ) {
        return;
      }

      setTimeSlots([]);

      setSlotsError(
        'Unable to load booking time slots. Please try again.'
      );

    } finally {

      if (
        mounted.current &&
        version === requestVersion.current
      ) {
        setSlotsLoading(false);
      }

    }

  }, []);

  // Load on mount and ignore obsolete responses on unmount.
  useEffect(() => {

    mounted.current = true;

    loadTimeSlots();

    return () => {
      mounted.current = false;
      requestVersion.current++;
    };

  }, [loadTimeSlots]);

  const unreadCount = notifications.filter(
    notification =>
      notification.userId === user.id &&
      !notification.read
  ).length;

  // Mark notifications as read only after API success.
  const handleMarkAllRead = async () => {

    if (
      !mounted.current ||
      markReadLock.current ||
      unreadCount === 0
    ) {
      return;
    }

    markReadLock.current = true;
    setMarkingRead(true);

    try {

      await markAllRead(user.id);

      if (mounted.current) {
        toast.success(
          'All notifications marked as read.'
        );
      }

    } catch {

      if (mounted.current) {
        toast.error(
          'Unable to mark notifications as read. Please try again.'
        );
      }

    } finally {

      markReadLock.current = false;

      if (mounted.current) {
        setMarkingRead(false);
      }

    }

  };

  return (
    <div className="space-y-6 animate-fade-in max-w-2xl mx-auto">

      {/* Page heading */}
      <div>
        <h1 className="text-2xl font-heading font-bold text-foreground">
          Settings
        </h1>

        <p className="text-sm text-muted-foreground mt-1">
          System information and notification management
        </p>
      </div>

      {/* System information */}
      <Card className="shadow-card">

        <CardHeader className="pb-3">

          <CardTitle className="text-base font-heading flex items-center gap-2">

            <Settings className="h-4 w-4 text-primary" />

            System Information

          </CardTitle>

        </CardHeader>

        <CardContent className="space-y-4">

          <div className="p-3 rounded-lg bg-muted/50">

            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-1">
              System Name
            </p>

            <p className="text-sm font-medium text-foreground">
              {SYSTEM_NAME}
            </p>

          </div>

          <div className="flex items-center justify-between p-3 rounded-lg bg-muted/50">

            <div>

              <p className="text-sm font-medium text-foreground">
                Total Venues
              </p>

              <p className="text-xs text-muted-foreground">
                Venues currently loaded
              </p>

            </div>

            <Badge
              variant="secondary"
              className="text-sm font-bold"
            >
              {venues.length}
            </Badge>

          </div>

        </CardContent>

      </Card>

      {/* Backend-driven booking time slots */}
      <Card className="shadow-card">

        <CardHeader className="pb-3">

          <div className="flex items-center justify-between gap-3">

            <CardTitle className="text-base font-heading flex items-center gap-2">

              <Clock className="h-4 w-4 text-primary" />

              Booking Time Slots

            </CardTitle>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={loadTimeSlots}
              disabled={slotsLoading}
              aria-label="Refresh booking time slots"
              className="shrink-0"
            >

              <RefreshCw
                className={`h-4 w-4 ${
                  slotsLoading ? 'animate-spin' : ''
                }`}
              />

              <span className="ml-1.5 hidden sm:inline">
                Refresh
              </span>

            </Button>

          </div>

        </CardHeader>

        <CardContent aria-busy={slotsLoading}>

          {slotsLoading ? (

            <div
              role="status"
              className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground"
            >

              <Loader2 className="h-5 w-5 animate-spin" />

              Loading booking time slots...

            </div>

          ) : slotsError ? (

            <div
              role="alert"
              className="rounded-lg border border-destructive/20 bg-destructive/5 p-4 space-y-3"
            >

              <div className="flex items-start gap-2">

                <AlertCircle className="h-4 w-4 mt-0.5 shrink-0 text-destructive" />

                <p className="text-sm text-destructive">
                  {slotsError}
                </p>

              </div>

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={loadTimeSlots}
              >
                Try Again
              </Button>

            </div>

          ) : timeSlots.length === 0 ? (

            <div
              role="status"
              className="rounded-lg bg-muted/50 p-6 text-center"
            >

              <Clock className="h-6 w-6 mx-auto mb-2 text-muted-foreground" />

              <p className="text-sm text-muted-foreground">
                No booking time slots are currently configured.
              </p>

            </div>

          ) : (

            <div className="space-y-2">

              {timeSlots.map(slot => (

                <div
                  key={slot.id}
                  className="flex items-center justify-between gap-3 p-2.5 rounded-lg bg-muted/50"
                >

                  <span className="text-sm text-foreground">
                    {slot.label}
                  </span>

                  <Badge
                    variant="outline"
                    className="text-[10px] shrink-0"
                  >
                    Configured
                  </Badge>

                </div>

              ))}

            </div>

          )}

          <p className="text-xs text-muted-foreground mt-3">

            Time slots are retrieved from the system database
            and used for venue reservations.

          </p>

        </CardContent>

      </Card>

      {/* Notification management */}
      <Card className="shadow-card">

        <CardHeader className="pb-3">

          <CardTitle className="text-base font-heading flex items-center gap-2 flex-wrap">

            <Bell className="h-4 w-4 text-primary" />

            Notifications

            {unreadCount > 0 && (

              <Badge className="bg-destructive text-destructive-foreground text-[10px]">
                {unreadCount} unread
              </Badge>

            )}

          </CardTitle>

        </CardHeader>

        <CardContent className="space-y-3">

          <div className="flex items-center justify-between p-3 rounded-lg bg-muted/50">

            <div>

              <p className="text-sm font-medium text-foreground">
                Unread Notifications
              </p>

              <p className="text-xs text-muted-foreground">
                Notifications awaiting your review
              </p>

            </div>

            <Badge variant="secondary">
              {unreadCount}
            </Badge>

          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            className="w-full"
            onClick={handleMarkAllRead}
            disabled={markingRead || unreadCount === 0}
            aria-busy={markingRead}
          >

            {markingRead ? (

              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                Marking notifications as read...
              </>

            ) : unreadCount === 0 ? (

              'No Unread Notifications'

            ) : (

              'Mark All Notifications as Read'

            )}

          </Button>

          <p className="text-xs text-muted-foreground">

            Manage the read status of your notifications.
            Individual notification delivery preferences are
            not currently configurable.

          </p>

        </CardContent>

      </Card>

      {/* About */}
      <Card className="shadow-card">

        <CardHeader className="pb-3">

          <CardTitle className="text-base font-heading flex items-center gap-2">

            <Building2 className="h-4 w-4 text-primary" />

            About

          </CardTitle>

        </CardHeader>

        <CardContent className="space-y-2">

          {[
            ['System', SYSTEM_NAME],
            [
              'Institution',
              'Jagan Institute of Management Studies'
            ],
            ['Version', 'v1.0.0'],
            [
              'Logged in as',
              `${user.name || 'User'} (${user.role})`
            ]
          ].map(([label, value]) => (

            <div
              key={label}
              className="flex justify-between gap-4 py-1.5 border-b border-border/50 last:border-0"
            >

              <span className="text-xs text-muted-foreground">
                {label}
              </span>

              <span className="text-xs font-medium text-foreground text-right break-words">
                {value}
              </span>

            </div>

          ))}

        </CardContent>

      </Card>

    </div>
  );
}
