import { useApp } from '@/contexts/AppContext';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { AlertCircle, XCircle } from 'lucide-react';
import { useRef, useState } from 'react';

export default function AllBookingsPage() {
  const { user } = useAuth();

  const {
    bookings = [],
    cancelBooking,
    loadData
  } = useApp();
  const [statusFilter, setStatusFilter] = useState('all');

  const [cancellingId, setCancellingId] = useState(null);

  const [cancellationMessage, setCancellationMessage] = useState('');

  const [cancellationError, setCancellationError] = useState('');

  const cancellationLock = useRef(false);

  // Additional frontend authorization protection.
  // Backend authorization remains mandatory.

  if (!user || user.role !== 'admin') {

    return (
      <div className="text-center py-16">
        <AlertCircle className="h-10 w-10 text-destructive mx-auto mb-3" />

        <p className="font-semibold text-foreground">
          Access Denied
        </p>

        <p className="text-sm text-muted-foreground mt-2">
          Only administrators can access all bookings.
        </p>
      </div>
    );
  }

  const canCancelBooking = (booking) => {

    return (
      user.role === 'admin' &&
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
      `Cancel booking for ${booking.facultyName || booking.facultyId}?\n\n` +
      `Venue: ${booking.venueName}\n` +
      `Date: ${booking.date}\n` +
      `Time: ${booking.timeSlotLabel}\n\n` +
      'Linked active equipment requests will be cancelled ' +
      'and pending slot transfer requests will be closed.\n\n' +
      'This action cannot be undone.'
    );

    if (!confirmed) return;

    cancellationLock.current = true;

    setCancellingId(booking.id);
    setCancellationMessage('');
    setCancellationError('');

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

  const filtered = statusFilter === 'all'
    ? bookings
    : bookings.filter(b => b.status === statusFilter);

  const statusVariant = (s) =>
    (s === 'confirmed' || s === 'approved') ? 'default' :
    s === 'cancelled' ? 'secondary' :
    s === 'rejected'  ? 'destructive' : 'secondary';

  const statusColor = (s) =>
    s === 'confirmed' ? 'bg-success/20 text-success border-success/30' :
    s === 'cancelled' ? 'bg-muted text-muted-foreground border-border' :
    s === 'rejected'  ? 'bg-destructive/20 text-destructive border-destructive/30' :
    'bg-warning/20 text-warning border-warning/30';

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
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-heading font-bold text-foreground">All Bookings</h1>
          <p className="text-sm text-muted-foreground mt-1">Overview of all venue bookings</p>
        </div>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-44">
            <SelectValue placeholder="Filter" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All ({bookings.length})</SelectItem>
            <SelectItem value="confirmed">Confirmed ({bookings.filter(b => b.status === 'confirmed').length})</SelectItem>
            <SelectItem value="cancelled">Cancelled ({bookings.filter(b => b.status === 'cancelled').length})</SelectItem>
            <SelectItem value="rejected">Rejected ({bookings.filter(b => b.status === 'rejected').length})</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {filtered.length === 0 && (
        <div className="text-center py-16">
          <AlertCircle className="h-10 w-10 text-muted-foreground/30 mx-auto mb-3" />
          <p className="text-muted-foreground">No bookings found for this filter.</p>
        </div>
      )}

      <div className="space-y-3">
        {filtered.map(b => (
          <Card key={b.id} className="shadow-card">
            <CardContent className="p-4">
              <div className="flex items-start justify-between gap-3 flex-wrap">
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-sm text-foreground">{b.purpose}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    <span className="font-medium text-foreground">{b.facultyName}</span>
                    {' • '}{b.venueName}{' • '}{b.date}{' • '}{b.timeSlotLabel}
                  </p>
                  {b.notes && (
                    <p className="text-xs text-muted-foreground/70 mt-1 italic">Note: {b.notes}</p>
                  )}
                  {b.equipmentNeeded && b.equipmentNeeded.length > 0 && (
                    <div className="flex flex-wrap gap-1 mt-2">
                      {b.equipmentNeeded.map(eq => (
                        <span key={eq} className="text-[10px] px-1.5 py-0.5 bg-accent text-accent-foreground rounded">{eq}</span>
                      ))}
                    </div>
                  )}
                  <p className="text-[10px] text-muted-foreground/50 mt-1">
                    Booked {new Date(b.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                  </p>
                </div>
                <span className={`px-2.5 py-0.5 rounded-full text-xs font-medium border capitalize shrink-0 ${statusColor(b.status)}`}>
                  {b.status}
                </span>
              </div>
            {canCancelBooking(b) && (

                <div className="flex justify-end mt-3 pt-3 border-t border-border">

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={cancellingId !== null}
                    onClick={() => handleCancelBooking(b)}
                    aria-label={`Cancel booking for ${b.facultyName || b.facultyId} at ${b.venueName} on ${b.date}`}
                    className="text-destructive border-destructive/30 hover:bg-destructive/10 hover:text-destructive"
                  >

                    <XCircle className="h-4 w-4 mr-1.5" />

                    {cancellingId === b.id
                      ? 'Cancelling...'
                      : 'Cancel Booking'}

                  </Button>

                </div>

              )}

            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
