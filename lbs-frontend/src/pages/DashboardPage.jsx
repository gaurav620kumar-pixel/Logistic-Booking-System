import { useAuth } from '@/contexts/AuthContext';
import { useApp } from '@/contexts/AppContext';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle
} from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

import {
  CalendarCheck,
  MapPin,
  Bell,
  Clock,
  Wrench,
  AlertTriangle
} from 'lucide-react';

import { useNavigate } from 'react-router-dom';

export default function DashboardPage() {
  const { user } = useAuth();

  const {
    bookings = [],
    venues = [],
    notifications = [],
    equipmentRequests = []
  } = useApp();

  const navigate = useNavigate();

  if (!user) return null;

  const isAdmin = user.role === 'admin';
  const isStaff = user.role === 'staff';
  const isFaculty = user.role === 'faculty';

  const assignedVenues = isStaff
    ? venues.filter(
        venue =>
          String(venue.assignedStaff) === String(user.id)
      )
    : [];

  const assignedVenueIds = new Set(
    assignedVenues.map(venue => venue.id)
  );


  const userBookings = isAdmin
    ? bookings
    : isStaff
      ? bookings.filter(
          booking =>
            assignedVenueIds.has(booking.venueId) &&
            ['pending', 'approved', 'confirmed'].includes(
              booking.status
            )
        )
      : bookings.filter(
          booking => booking.facultyId === user.id
        );

  // Sort newest dates first.
  const recentBookings = [...userBookings].sort(
    (a, b) => {
      const dateComparison = b.date.localeCompare(a.date);

      if (dateComparison !== 0) {
        return dateComparison;
      }

      return (b.createdAt || '').localeCompare(
        a.createdAt || ''
      );
    }
  );

  const userNotifs = notifications.filter(
    notification =>
      notification.userId === user.id &&
      !notification.read
  );

  const myEquipReqs = equipmentRequests.filter(
    request =>
      String(request.staffId) === String(user.id)
  );

  const pendingEquipment = myEquipReqs.filter(
    request => request.status === 'pending'
  );

  const confirmedBookings = userBookings.filter(
    booking => booking.status === 'confirmed'
  );

  const approvedBookings = userBookings.filter(
    booking => booking.status === 'approved'
  );

  const maintenanceVenues = venues.filter(
    venue => venue.status === 'maintenance'
  );

  const statCards = isAdmin
    ? [
        {
          label: 'Total Bookings',
          value: bookings.length,
          icon: CalendarCheck,
          color: 'text-primary',
          link: '/all-bookings'
        },
        {
          label: 'Total Venues',
          value: venues.length,
          icon: MapPin,
          color: 'text-success',
          link: '/manage-venues'
        },
        {
          label: 'Under Maintenance',
          value: maintenanceVenues.length,
          icon: AlertTriangle,
          color: 'text-destructive',
          link: '/manage-venues'
        }
      ]
    : isStaff
      ? [
          {
            label: 'Total Equipment Requests',
            value: myEquipReqs.length,
            icon: Wrench,
            color: 'text-primary',
            link: '/equipment-requests'
          },
          {
            label: 'Pending Acknowledgement',
            value: pendingEquipment.length,
            icon: Clock,
            color: 'text-warning',
            link: '/equipment-requests'
          },
          {
            label: 'Assigned Venues',
            value: assignedVenues.length,
            icon: MapPin,
            color: 'text-success',
            link: '/venues'
          },
          {
            label: 'Unread Alerts',
            value: userNotifs.length,
            icon: Bell,
            color: 'text-destructive',
            link: '/notifications'
          }
        ]
      : [
          {
            label: 'My Bookings',
            value: userBookings.length,
            icon: CalendarCheck,
            color: 'text-primary',
            link: '/my-bookings'
          },
          {
            label: 'Confirmed',
            value: confirmedBookings.length,
            icon: Clock,
            color: 'text-success',
            link: '/my-bookings'
          },
          {
            label: 'Approved',
            value: approvedBookings.length,
            icon: CalendarCheck,
            color: 'text-success',
            link: '/my-bookings'
          },
          {
            label: 'Notifications',
            value: userNotifs.length,
            icon: Bell,
            color: 'text-info',
            link: '/notifications'
          }
        ];

  const statusVariant = (status) => {
    if (
      status === 'confirmed' ||
      status === 'approved'
    ) {
      return 'default';
    }

    if (
      status === 'cancelled' ||
      status === 'pending'
    ) {
      return 'secondary';
    }

    return 'destructive';
  };

  const bookingsLink = isAdmin
    ? '/all-bookings'
    : isStaff
      ? '/venues'
      : '/my-bookings';

  const venuesLink = isAdmin
    ? '/manage-venues'
    : '/venues';

  return (
    <div className="space-y-6 animate-fade-in">

      {/* PAGE HEADER */}
      <div>
        <h1 className="text-2xl font-heading font-bold text-foreground">
          Welcome, {user.name?.split(' ')[0] || 'User'}
        </h1>

        <p className="text-sm text-muted-foreground mt-1">
          {isAdmin
            ? 'System overview & management'
            : isStaff
              ? 'Equipment & venue management'
              : "Here's your booking overview"}
        </p>
      </div>

      {/* STATISTICS */}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">

        {statCards.map(stat => (
          <Card
            key={stat.label}
            className="shadow-card hover:shadow-card-hover transition-all cursor-pointer hover:scale-[1.02] active:scale-100 border hover:border-primary/30"
            onClick={() => navigate(stat.link)}
            title={`Go to ${stat.label}`}
          >
            <CardContent className="p-4">

              <div className="flex items-center justify-between mb-2">

                <stat.icon
                  className={`h-5 w-5 ${stat.color}`}
                />

                <span
                  className={`text-2xl font-heading font-bold ${stat.color}`}
                >
                  {stat.value}
                </span>

              </div>

              <p className="text-xs text-muted-foreground">
                {stat.label}
              </p>

            </CardContent>
          </Card>
        ))}

      </div>

      {/* RECENT BOOKINGS */}

      <Card className="shadow-card">

        <CardHeader className="pb-3">

          <div className="flex items-center justify-between">

            <CardTitle className="text-base font-heading">
              {isStaff
                ? 'Recent Venue Bookings'
                : 'Recent Bookings'}
            </CardTitle>

            <button
              type="button"
              className="text-xs text-primary hover:underline"
              onClick={() => navigate(bookingsLink)}
            >
              View all →
            </button>

          </div>

        </CardHeader>

        <CardContent>

          {recentBookings.length === 0 ? (

            <p className="text-sm text-muted-foreground">
              {isStaff
                ? 'No active bookings for your assigned venues.'
                : 'No bookings yet.'}
            </p>

          ) : (

            <div className="space-y-3">

              {recentBookings.slice(0, 5).map(booking => (

                <div
                  key={booking.id}
                  className="flex items-center justify-between p-3 rounded-lg bg-muted/50"
                >

                  <div className="flex-1 min-w-0">

                    <p className="text-sm font-medium text-foreground truncate">
                      {booking.purpose ||
                        (isStaff
                          ? 'Venue Booking'
                          : 'Booking')}
                    </p>

                    <p className="text-xs text-muted-foreground">
                      {booking.venueName}
                      {' • '}
                      {booking.date}
                      {' • '}
                      {booking.timeSlotLabel}
                    </p>

                    {(isAdmin || isStaff) &&
                      booking.facultyName && (

                        <p className="text-xs text-muted-foreground mt-1">
                          Booked by {booking.facultyName}
                        </p>

                      )}

                  </div>

                  <Badge
                    variant={statusVariant(booking.status)}
                    className="ml-2 shrink-0 capitalize"
                  >
                    {booking.status}
                  </Badge>

                </div>

              ))}

            </div>

          )}

        </CardContent>
      </Card>

      {/* VENUE AVAILABILITY */}

      <Card className="shadow-card">

        <CardHeader className="pb-3">

          <div className="flex items-center justify-between">

            <CardTitle className="text-base font-heading">
              Venue Availability
            </CardTitle>

            <button
              type="button"
              className="text-xs text-primary hover:underline"
              onClick={() => navigate(venuesLink)}
            >
              View all →
            </button>

          </div>

        </CardHeader>

        <CardContent>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">

            {venues.slice(0, 6).map(venue => (

              <div
                key={venue.id}
                className="flex items-center gap-3 p-3 rounded-lg border bg-card cursor-pointer hover:bg-muted/50 transition-colors"
                onClick={() => navigate(venuesLink)}
              >

                <div
                  className={`h-2.5 w-2.5 rounded-full shrink-0 ${
                    venue.status === 'available'
                      ? 'bg-success'
                      : venue.status === 'maintenance'
                        ? 'bg-warning'
                        : 'bg-destructive'
                  }`}
                />

                <div className="min-w-0">

                  <p className="text-sm font-medium text-foreground truncate">
                    {venue.name}
                  </p>

                  <p className="text-xs text-muted-foreground capitalize">
                    {venue.type}
                    {' • '}
                    {venue.capacity} seats
                    {' • '}
                    {venue.status}
                  </p>

                </div>

              </div>

            ))}

          </div>

        </CardContent>

      </Card>

    </div>
  );
}
