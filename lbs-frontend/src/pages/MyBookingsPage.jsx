import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { useApp } from '@/contexts/AppContext';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select';

import {
  CalendarCheck,
  XCircle,
  AlertCircle
} from 'lucide-react';

export default function MyBookingsPage() {
  const { user } = useAuth();
  const { bookings = [], cancelBooking, loadData } = useApp();

  const navigate = useNavigate();

  const [statusFilter, setStatusFilter] = useState('all');

  const [cancellingId, setCancellingId] = useState(null);
  const [cancellationMessage, setCancellationMessage] = useState('');
  const [cancellationError, setCancellationError] = useState('');

  const cancellationLock = useRef(false);

  if (!user) return null;

  const canCancelBooking = (booking) => {

    return (
      ['faculty', 'admin'].includes(user.role) &&
      booking.facultyId === user.id &&
      ['pending', 'approved', 'confirmed'].includes(
        booking.status
      )
    );
  };

  const handleCancelBooking = async (booking) => {

    if (
      cancellationLock.current ||
      !canCancelBooking(booking)
    ) {
      return;
    }

    const confirmed = window.confirm(
      `Cancel your booking for ${booking.venueName} ` +
      `on ${booking.date} (${booking.timeSlotLabel})?\n\n` +
      'Linked active equipment requests will be cancelled ' +
      'and pending slot transfer requests will be closed.\n\n' +
      'This action cannot be undone.'
    );

    if (!confirmed) return;

    cancellationLock.current = true;

    setCancellingId(booking.id);
    setCancellationError('');
    setCancellationMessage('');

    try {

      await cancelBooking(booking.id);

      setCancellationMessage(
        'Booking cancelled successfully.'
      );

    } catch (error) {

      setCancellationError(
        error?.message ||
        'Unable to cancel booking. Please refresh and try again.'
      );

      if ([403, 404, 409].includes(error?.status)) {

        try {
          await loadData();
        } catch (refreshError) {
          console.warn(
            'Unable to refresh bookings:',
            refreshError
          );
        }
      }

    } finally {

      cancellationLock.current = false;
      setCancellingId(null);
    }
  };


  const myBookings = bookings.filter(
    (booking) => booking.facultyId === user.id
  );


  const filtered =
    statusFilter === 'all'
      ? myBookings
      : myBookings.filter(
          (booking) => booking.status === statusFilter
        );


  const statusIcon = {
    confirmed: CalendarCheck,
    approved: CalendarCheck,
    cancelled: XCircle,
    rejected: XCircle
  };

  const statusColor = {
    confirmed: 'text-success',
    approved: 'text-success',
    cancelled: 'text-muted-foreground',
    rejected: 'text-destructive'
  };


  const statusBadgeClass = (status) => {
    if (
      status === 'confirmed' ||
      status === 'approved'
    ) {
      return 'bg-success/20 text-success border-success/30';
    }

    if (status === 'cancelled') {
      return 'bg-muted text-muted-foreground border-border';
    }

    if (status === 'rejected') {
      return 'bg-destructive/20 text-destructive border-destructive/30';
    }

    return 'bg-warning/20 text-warning border-warning/30';
  };


  const handleEquipmentRequest = (booking) => {
    if (booking.status !== 'confirmed') {
      return;
    }

    navigate('/requests', {
      state: {
        equipmentBooking: {
          bookingId: booking.id,
          venueId: booking.venueId,
          venueName: booking.venueName,
          date: booking.date,
          timeSlotId: booking.timeSlotId,
          timeSlot: booking.timeSlotLabel
        }
      }
    });
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {cancellationMessage && (
        <div
          role="status"
          className="rounded-lg border border-success/30 bg-success/10 p-3 text-sm text-success"
        >
          {cancellationMessage}
        </div>
      )}

      {cancellationError && (
        <div
          role="alert"
          className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive"
        >
          {cancellationError}
        </div>
      )}


      {/* PAGE HEADER */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">

        <div>
          <h1 className="text-2xl font-heading font-bold text-foreground">
            My Bookings
          </h1>

          <p className="text-sm text-muted-foreground mt-1">
            All your venue bookings
          </p>
        </div>

        <div className="flex gap-2">

          {/* STATUS FILTER */}
          <Select
            value={statusFilter}
            onValueChange={setStatusFilter}
          >
            <SelectTrigger className="w-36">
              <SelectValue placeholder="Filter" />
            </SelectTrigger>

            <SelectContent>
              <SelectItem value="all">
                All ({myBookings.length})
              </SelectItem>

              <SelectItem value="confirmed">
                Confirmed (
                {myBookings.filter(
                  (b) => b.status === 'confirmed'
                ).length}
                )
              </SelectItem>

              <SelectItem value="cancelled">
                Cancelled (
                {myBookings.filter(
                  (b) => b.status === 'cancelled'
                ).length}
                )
              </SelectItem>

              <SelectItem value="rejected">
                Rejected (
                {myBookings.filter(
                  (b) => b.status === 'rejected'
                ).length}
                )
              </SelectItem>
            </SelectContent>
          </Select>

          {/* NEW BOOKING */}
          <Button
            size="sm"
            className="gradient-primary text-primary-foreground"
            onClick={() => navigate('/book')}
          >
            + New
          </Button>

        </div>
      </div>

      {/* EMPTY BOOKINGS */}
      {filtered.length === 0 ? (

        <div className="text-center py-16">

          <CalendarCheck className="h-12 w-12 text-muted-foreground/30 mx-auto mb-3" />

          <p className="text-muted-foreground">
            No bookings found.
          </p>

          <Button
            className="mt-4 gradient-primary text-primary-foreground"
            size="sm"
            onClick={() => navigate('/book')}
          >
            Book a Venue
          </Button>

        </div>

      ) : (

        <div className="space-y-3">

          {filtered.map((booking) => {

            const Icon =
              statusIcon[booking.status] || AlertCircle;

            const iconColor =
              statusColor[booking.status] ||
              'text-muted-foreground';

            return (

              <Card
                key={booking.id}
                className="shadow-card hover:shadow-card-hover transition-shadow"
              >
                <CardContent className="p-4">

                  <div className="flex items-start gap-3">

                    {/* BOOKING ICON */}
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-muted">
                      <Icon
                        className={`h-5 w-5 ${iconColor}`}
                      />
                    </div>

                    {/* BOOKING DETAILS */}
                    <div className="flex-1 min-w-0">

                      <div className="flex items-center justify-between gap-2 flex-wrap">

                        <p className="font-semibold text-sm text-foreground">
                          {booking.purpose}
                        </p>

                        <span
                          className={`px-2.5 py-0.5 rounded-full text-xs font-medium border capitalize shrink-0 ${statusBadgeClass(booking.status)}`}
                        >
                          {booking.status}
                        </span>

                      </div>

                      {/* VENUE, DATE, TIME */}
                      <p className="text-xs text-muted-foreground mt-1">
                        {booking.venueName}
                        {' • '}
                        {booking.date}
                        {' • '}
                        {booking.timeSlotLabel}
                      </p>

                      {/* EQUIPMENT */}
                      {booking.equipmentNeeded &&
                        booking.equipmentNeeded.length > 0 && (

                          <div className="flex flex-wrap gap-1 mt-1.5">

                            {booking.equipmentNeeded.map(
                              (equipment) => (

                                <span
                                  key={equipment}
                                  className="text-[10px] px-1.5 py-0.5 bg-accent text-accent-foreground rounded"
                                >
                                  {equipment}
                                </span>

                              )
                            )}

                          </div>

                        )}

                      {/* BOOKING NOTES */}
                      {booking.notes && (

                        <p className="text-xs text-muted-foreground/70 mt-1 italic">
                          Note: {booking.notes}
                        </p>

                      )}

                      {/* BOOKING CANCELLATION */}

                      {canCancelBooking(booking) && (

                        <div className="mt-3">

                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={cancellingId !== null}
                            onClick={() =>
                              handleCancelBooking(booking)
                            }
                            aria-label={`Cancel booking for ${booking.venueName} on ${booking.date}`}
                            className="text-destructive border-destructive/30 hover:bg-destructive/10 hover:text-destructive"
                          >

                            <XCircle className="h-4 w-4 mr-1.5" />

                            {cancellingId === booking.id
                              ? 'Cancelling...'
                              : 'Cancel Booking'}

                          </Button>

                        </div>

                      )}

                      {/* REQUEST EQUIPMENT BUTTON */}
                      {booking.status === 'confirmed' && (

                        <button
                          type="button"
                          disabled={cancellingId !== null}
                          className="text-xs text-primary hover:underline mt-1.5 flex items-center gap-1"
                          onClick={() =>
                            handleEquipmentRequest(booking)
                          }
                        >
                          + Request equipment setup for this booking
                        </button>

                      )}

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
