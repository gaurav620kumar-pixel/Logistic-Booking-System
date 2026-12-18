
import { useMemo, useRef, useState } from 'react';

import {
  Card,
  CardContent,
  CardHeader,
  CardTitle
} from '@/components/ui/card';

import { Button } from '@/components/ui/button';

import {
  BarChart3,
  PieChart,
  RefreshCw,
  Loader2,
  AlertCircle
} from 'lucide-react';

import { useApp } from '@/contexts/AppContext';
import { useAuth } from '@/contexts/AuthContext';

import { toast } from 'sonner';

const STATUS_CONFIG = [
  {
    key: 'confirmed',
    label: 'Confirmed',
    color: 'bg-success'
  },
  {
    key: 'approved',
    label: 'Approved',
    color: 'bg-success'
  },
  {
    key: 'pending',
    label: 'Pending',
    color: 'bg-warning'
  },
  {
    key: 'rejected',
    label: 'Rejected',
    color: 'bg-destructive'
  },
  {
    key: 'cancelled',
    label: 'Cancelled',
    color: 'bg-muted-foreground'
  },
  {
    key: 'unknown',
    label: 'Other / Unknown',
    color: 'bg-muted-foreground'
  }
];

export default function ReportsPage() {

  const { user, isAuthenticated } = useAuth();

  if (!isAuthenticated || user?.role !== 'admin') {

    return (
      <div
        role="alert"
        className="rounded-lg border p-6 text-center"
      >
        <p className="text-sm font-medium text-destructive">
          Access denied. Administrator access is required.
        </p>
      </div>
    );

  }

  return <ReportsContent key={user.id} />;
}

function ReportsContent() {

  const {
    bookings,
    venues,
    loadData,
    refreshing,
    refreshError
  } = useApp();

  const refreshLock = useRef(false);

  const [manualRefreshing, setManualRefreshing] =
    useState(false);

  const isRefreshing =
    refreshing || manualRefreshing;

  const analytics = useMemo(() => {

    const statusBreakdown = {
      confirmed: 0,
      approved: 0,
      pending: 0,
      rejected: 0,
      cancelled: 0,
      unknown: 0
    };

    const venueBookingCounts = new Map();

    const venueIds = new Set(
      venues.map(venue => venue.id)
    );

    let unmatchedBookings = 0;

    for (const booking of bookings) {

      const status = booking.status;

      if (
        Object.prototype.hasOwnProperty.call(
          statusBreakdown,
          status
        )
      ) {

        statusBreakdown[status]++;

      } else {

        statusBreakdown.unknown++;

      }

      // Count successful reservations only.
      if (
        status === 'approved' ||
        status === 'confirmed'
      ) {

        if (!venueIds.has(booking.venueId)) {

          unmatchedBookings++;

        } else {

          const currentCount =
            venueBookingCounts.get(booking.venueId) || 0;

          venueBookingCounts.set(
            booking.venueId,
            currentCount + 1
          );

        }

      }

    }

    const venueUsage = venues
      .map(venue => ({
        id: venue.id,
        name: venue.name,
        bookingCount:
          venueBookingCounts.get(venue.id) || 0
      }))
      .sort(
        (a, b) =>
          b.bookingCount - a.bookingCount ||
          String(a.name).localeCompare(String(b.name))
      );

    const maxVenueBookings = venueUsage.reduce(
      (maximum, venue) =>
        Math.max(maximum, venue.bookingCount),
      1
    );

    return {
      statusBreakdown,
      venueUsage,
      maxVenueBookings,
      unmatchedBookings,
      totalBookings: bookings.length,
      totalVenues: venues.length,
      successfulBookings:
        statusBreakdown.approved +
        statusBreakdown.confirmed
    };

  }, [bookings, venues]);

  const {
    statusBreakdown,
    venueUsage,
    maxVenueBookings,
    unmatchedBookings,
    totalBookings,
    totalVenues,
    successfulBookings
  } = analytics;

  const handleRefresh = async () => {

    if (
      refreshLock.current ||
      refreshing
    ) {
      return;
    }

    refreshLock.current = true;
    setManualRefreshing(true);

    try {

      const result = await loadData();

      if (result?.superseded) {
        return;
      }

      if (result?.ok !== true) {

        toast.error(
          'Some report data could not be refreshed.'
        );

        return;

      }

      toast.success('Reports refreshed successfully.');

    } catch {

      toast.error(
        'Unable to refresh reports. Please try again.'
      );

    } finally {

      refreshLock.current = false;
      setManualRefreshing(false);

    }

  };

  return (
    <div className="space-y-6 animate-fade-in">

      {/* Page heading */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">

        <div>

          <h1 className="text-2xl font-heading font-bold text-foreground">
            Reports & Analytics
          </h1>

          <p className="text-sm text-muted-foreground mt-1">
            Booking statistics and venue activity
          </p>

        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={handleRefresh}
          disabled={isRefreshing}
          aria-busy={isRefreshing}
        >

          {isRefreshing ? (

            <Loader2 className="h-4 w-4 mr-2 animate-spin" />

          ) : (

            <RefreshCw className="h-4 w-4 mr-2" />

          )}

          {isRefreshing ? 'Refreshing...' : 'Refresh Reports'}

        </Button>

      </div>

      {/* Data freshness warning */}
      {refreshError && (

        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-destructive/20 bg-destructive/5 p-3"
        >

          <AlertCircle className="h-4 w-4 mt-0.5 shrink-0 text-destructive" />

          <p className="text-sm text-destructive">
            Some application data could not be loaded.
            Report values may be incomplete or outdated.
            Refresh before relying on these statistics.
          </p>

        </div>

      )}

      <p className="text-xs text-muted-foreground">

        Statistics include all currently loaded booking
        records, including historical bookings.

      </p>

      {/* Summary */}
      <Card className="shadow-card">

        <CardHeader className="pb-3">

          <CardTitle className="text-base font-heading">
            Summary
          </CardTitle>

        </CardHeader>

        <CardContent>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">

            <div className="text-center p-3 bg-muted/50 rounded-lg">

              <p className="text-2xl font-heading font-bold text-foreground">
                {totalBookings}
              </p>

              <p className="text-xs text-muted-foreground">
                Total Bookings
              </p>

            </div>

            <div className="text-center p-3 bg-muted/50 rounded-lg">

              <p className="text-2xl font-heading font-bold text-foreground">
                {totalVenues}
              </p>

              <p className="text-xs text-muted-foreground">
                Total Venues
              </p>

            </div>

            <div className="text-center p-3 bg-muted/50 rounded-lg">

              <p className="text-2xl font-heading font-bold text-success">
                {successfulBookings}
              </p>

              <p className="text-xs text-muted-foreground">
                Approved / Confirmed
              </p>

            </div>

            <div className="text-center p-3 bg-muted/50 rounded-lg">

              <p className="text-2xl font-heading font-bold text-warning">
                {statusBreakdown.pending}
              </p>

              <p className="text-xs text-muted-foreground">
                Pending
              </p>

            </div>

          </div>

        </CardContent>

      </Card>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">

        {/* Booking status breakdown */}
        <Card className="shadow-card">

          <CardHeader className="pb-3">

            <CardTitle className="text-base font-heading flex items-center gap-2">

              <PieChart className="h-4 w-4 text-primary" />

              Booking Status

            </CardTitle>

          </CardHeader>

          <CardContent>

            {totalBookings === 0 ? (

              <p
                role="status"
                className="text-sm text-muted-foreground text-center py-6"
              >
                No booking records are currently loaded.
              </p>

            ) : (

              <div className="space-y-4">

                {STATUS_CONFIG
                  .filter(
                    status =>
                      status.key !== 'unknown' ||
                      statusBreakdown.unknown > 0
                  )
                  .map(status => {

                    const count =
                      statusBreakdown[status.key];

                    const percentage =
                      (count / totalBookings) * 100;

                    return (

                      <div
                        key={status.key}
                        className="space-y-1.5"
                      >

                        <div className="flex items-center justify-between gap-3">

                          <span className="text-sm text-foreground">
                            {status.label}
                          </span>

                          <span className="text-sm font-medium text-foreground">

                            {count}

                            <span className="ml-2 text-xs text-muted-foreground">
                              ({percentage.toFixed(1)}%)
                            </span>

                          </span>

                        </div>

                        <div
                          role="progressbar"
                          aria-label={`${status.label} booking percentage`}
                          aria-valuemin={0}
                          aria-valuemax={100}
                          aria-valuenow={Number(
                            percentage.toFixed(1)
                          )}
                          className="h-2 bg-muted rounded-full overflow-hidden"
                        >

                          <div
                            className={`h-full rounded-full transition-all ${status.color}`}
                            style={{
                              width: `${percentage}%`
                            }}
                          />

                        </div>

                      </div>

                    );

                  })}

              </div>

            )}

          </CardContent>

        </Card>

        {/* Venue booking activity */}
        <Card className="shadow-card">

          <CardHeader className="pb-3">

            <CardTitle className="text-base font-heading flex items-center gap-2">

              <BarChart3 className="h-4 w-4 text-primary" />

              Venue Booking Activity

            </CardTitle>

          </CardHeader>

          <CardContent>

            {venueUsage.length === 0 ? (

              <p
                role="status"
                className="text-sm text-muted-foreground text-center py-6"
              >
                No venue records are currently loaded.
              </p>

            ) : (

              <div className="space-y-4">

                {venueUsage.map(venue => {

                  const relativePercentage =
                    (venue.bookingCount /
                      maxVenueBookings) * 100;

                  return (

                    <div
                      key={venue.id}
                      className="space-y-1.5"
                    >

                      <div className="flex items-center justify-between gap-3">

                        <span className="text-sm text-foreground break-words">
                          {venue.name}
                        </span>

                        <span className="text-sm font-medium text-foreground">
                          {venue.bookingCount}
                        </span>

                      </div>

                      <div
                        className="h-2 bg-muted rounded-full overflow-hidden"
                        aria-hidden="true"
                      >

                        <div
                          className="h-full rounded-full bg-primary transition-all"
                          style={{
                            width: `${relativePercentage}%`
                          }}
                        />

                      </div>

                    </div>

                  );

                })}

              </div>

            )}

            <p className="text-xs text-muted-foreground mt-4">

              Counts include approved and confirmed
              bookings. Bars compare booking activity
              relative to the most-booked venue, not
              venue capacity or occupancy.

            </p>

            {unmatchedBookings > 0 && (

              <div
                role="alert"
                className="mt-3 rounded-lg bg-muted/50 p-3"
              >

                <p className="text-xs text-muted-foreground">

                  {unmatchedBookings} approved or confirmed
                  booking(s) reference venues that are not
                  currently loaded.

                </p>

              </div>

            )}

          </CardContent>

        </Card>

      </div>

    </div>
  );
}
