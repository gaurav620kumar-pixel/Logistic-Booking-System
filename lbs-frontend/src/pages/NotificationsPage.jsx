
import { useAuth } from '@/contexts/AuthContext';
import { useApp } from '@/contexts/AppContext';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';

import {
  Bell,
  CalendarCheck,
  XCircle,
  Calendar,
  MessageSquare,
  Settings,
  Wrench,
  CheckCheck,
  ArrowRight
} from 'lucide-react';

import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';

// Notification icon and color configuration.

const typeConfig = {
  booking: {
    icon: CalendarCheck,
    color: 'text-success'
  },

  cancellation: {
    icon: XCircle,
    color: 'text-destructive'
  },

  timetable: {
    icon: Calendar,
    color: 'text-primary'
  },

  request: {
    icon: MessageSquare,
    color: 'text-info'
  },

  system: {
    icon: Settings,
    color: 'text-muted-foreground'
  },

  equipment: {
    icon: Wrench,
    color: 'text-warning'
  },

  maintenance: {
    icon: Wrench,
    color: 'text-warning'
  }
};

export default function NotificationsPage() {

  const { user } = useAuth();

  const {
    notifications = [],
    markNotificationRead,
    markAllRead
  } = useApp();

  const navigate = useNavigate();

  if (!user) return null;

  // Display only notifications belonging to
  // the currently authenticated user.

  const notifs = notifications
    .filter(n => n.userId === user.id)
    .sort(
      (a, b) =>
        new Date(b.createdAt).getTime() -
        new Date(a.createdAt).getTime()
    );

  const unreadCount = notifs.filter(
    n => !n.read
  ).length;

  const getDestination = (notification) => {

    // STAFF NAVIGATION

    if (user.role === 'staff') {

      switch (notification.type) {

        case 'equipment':
          return '/equipment-requests';

        default:
          return '/dashboard';
      }
    }

    // FACULTY NAVIGATION

    if (user.role === 'faculty') {

      switch (notification.type) {

        case 'equipment':
        case 'request':
          return '/requests';

        case 'booking':
        case 'cancellation':
        case 'timetable':
          return '/my-bookings';

        case 'system':
        case 'maintenance':
        default:
          return '/dashboard';
      }
    }

    // ADMINISTRATOR NAVIGATION

    if (user.role === 'admin') {

      switch (notification.type) {

        case 'request':
          return '/transfer-requests';

        case 'booking':
        case 'cancellation':
        case 'timetable':
          return '/all-bookings';

        case 'equipment':
          return '/equipment-requests';

        case 'maintenance':
          return '/manage-venues';

        case 'system':
        default:
          return '/dashboard';
      }
    }

    // Safe fallback.

    return '/dashboard';
  };

  const handleClick = async (notification) => {

    try {

      // Additional frontend ownership check.

      if (notification.userId !== user.id) {

        toast.error(
          'You cannot access this notification.'
        );

        return;
      }

      // Only update unread notifications.

      if (!notification.read) {

        await markNotificationRead(
          notification.id
        );
      }

      // Navigate according to role and notification type.

      navigate(
        getDestination(notification)
      );

    } catch (error) {

      console.error(
        'Failed to open notification:',
        error
      );

      toast.error(
        error?.message ||
        'Unable to open notification. Please try again.'
      );
    }
  };

  const handleMarkAllRead = async () => {

    try {

      if (unreadCount === 0) return;

      await markAllRead(user.id);

    } catch (error) {

      console.error(
        'Failed to mark all notifications as read:',
        error
      );

      toast.error(
        error?.message ||
        'Unable to mark notifications as read.'
      );
    }
  };

  // Safely format notification timestamps.

  const formatDate = (value) => {

    if (!value) return 'Date unavailable';

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {

      return 'Date unavailable';
    }

    return date.toLocaleString(
      'en-IN',
      {
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit'
      }
    );
  };

  return (

    <div className="space-y-6 animate-fade-in max-w-2xl mx-auto">

      {/* PAGE HEADER */}

      <div className="flex items-center justify-between gap-3">

        <div>

          <h1 className="text-2xl font-heading font-bold text-foreground">

            Notifications

          </h1>

          <p className="text-sm text-muted-foreground mt-1">

            {unreadCount} unread

          </p>

        </div>

        {unreadCount > 0 && (

          <Button

            variant="outline"

            size="sm"

            onClick={handleMarkAllRead}

            className="text-xs"

          >

            <CheckCheck className="mr-1.5 h-3.5 w-3.5" />

            Mark all read

          </Button>

        )}

      </div>

      {/* EMPTY STATE */}

      {notifs.length === 0 ? (

        <div className="text-center py-16">

          <Bell className="h-12 w-12 text-muted-foreground/30 mx-auto mb-3" />

          <p className="text-muted-foreground">

            No notifications yet.

          </p>

        </div>

      ) : (

        <div className="space-y-2">

          {notifs.map(n => {

            const cfg =
              typeConfig[n.type] ||
              typeConfig.system;

            const Icon = cfg.icon;

            return (

              <Card

                key={n.id}

                className={`shadow-card transition-all cursor-pointer hover:shadow-card-hover group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary
                  ${
                    !n.read

                      ? 'border-l-4 border-l-primary bg-primary/5'

                      : 'opacity-80 hover:opacity-100'
                  }`}

                onClick={() => handleClick(n)}

                role="button"

                tabIndex={0}

                aria-label={`${n.read ? '' : 'Unread notification: '}${n.title}`}

                onKeyDown={(event) => {

                  if (
                    event.key === 'Enter' ||
                    event.key === ' '
                  ) {

                    event.preventDefault();

                    if (!event.repeat) {

                      handleClick(n);
                    }
                  }
                }}

                title="Click to view details"

              >

                <CardContent className="p-4 flex items-start gap-3">

                  {/* NOTIFICATION ICON */}

                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-muted">

                    <Icon

                      className={`h-4 w-4 ${cfg.color}`}

                    />

                  </div>

                  {/* NOTIFICATION CONTENT */}

                  <div className="flex-1 min-w-0">

                    <div className="flex items-center gap-2">

                      <p className="text-sm font-medium text-foreground break-words">

                        {n.title}

                      </p>

                      {!n.read && (

                        <span

                          className="h-2 w-2 rounded-full bg-primary shrink-0"

                          aria-hidden="true"

                        />

                      )}

                    </div>

                    {/* NOTIFICATION MESSAGE */}

                    <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed break-words whitespace-pre-wrap">

                      {n.message}

                    </p>

                    {/* DATE AND NAVIGATION */}

                    <div className="flex items-center justify-between gap-2 mt-1.5">

                      <p className="text-[10px] text-muted-foreground/60">

                        {formatDate(n.createdAt)}

                      </p>

                      <span className="flex items-center gap-1 text-[10px] text-primary opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity">

                        Click to view

                        <ArrowRight className="h-3 w-3" />

                      </span>

                    </div>

                  </div>

                </CardContent>

              </Card>

            );
          })}

        </div>

      )}

    </div>
  );
}
