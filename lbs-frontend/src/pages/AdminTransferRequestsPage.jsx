
import { useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';

import { useAuth } from '@/contexts/AuthContext';
import { useApp } from '@/contexts/AppContext';

import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

import {
  ArrowRight,
  ArrowLeftRight,
  Calendar,
  CalendarCheck,
  Clock,
  Check,
  X,
  Search,
  RefreshCw,
  ShieldCheck,
  AlertTriangle,
  Loader2,
  MessageSquare
} from 'lucide-react';

import { toast } from 'sonner';

const FILTERS = [
  { key: 'all', label: 'All Requests' },
  { key: 'pending', label: 'Pending' },
  { key: 'accepted', label: 'Accepted' },
  { key: 'declined', label: 'Declined' }
];

const STATUS_CONFIG = {
  pending: {
    label: 'Pending',
    className: 'bg-warning/10 text-warning border-warning/30'
  },

  accepted: {
    label: 'Accepted',
    className: 'bg-success/10 text-success border-success/30'
  },

  declined: {
    label: 'Declined',
    className: 'bg-destructive/10 text-destructive border-destructive/30'
  }
};

function formatDate(value) {

  if (!value) return 'Date unavailable';

  const date = new Date(`${value}T00:00:00`);

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return date.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  });
}

function formatDateTime(value) {

  if (!value) return 'Unavailable';

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return 'Unavailable';
  }

  return date.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

export default function AdminTransferRequestsPage() {

  const { user } = useAuth();

  const {
    compromiseRequests = [],
    bookings = [],
    respondCompromiseRequest,
    loadData
  } = useApp();

  const navigate = useNavigate();

  const [activeFilter, setActiveFilter] = useState('pending');
  const [search, setSearch] = useState('');
  const [processing, setProcessing] = useState(null);
  const [refreshing, setRefreshing] = useState(false);

  // Prevent simultaneous decision submissions.

  const actionLock = useRef(false);

  // Calculate request statistics.

  const pendingCount = compromiseRequests.filter(
    request => request.status === 'pending'
  ).length;

  const acceptedCount = compromiseRequests.filter(
    request => request.status === 'accepted'
  ).length;

  const declinedCount = compromiseRequests.filter(
    request => request.status === 'declined'
  ).length;

  const counts = {
    all: compromiseRequests.length,
    pending: pendingCount,
    accepted: acceptedCount,
    declined: declinedCount
  };

  // Search and filter requests.

  const normalizedSearch = search.trim().toLowerCase();

  const filteredRequests = compromiseRequests
    .filter(request => {

      const matchesStatus =
        activeFilter === 'all' ||
        request.status === activeFilter;

      if (!matchesStatus) return false;

      if (!normalizedSearch) return true;

      const searchableText = [
        request.fromFacultyName,
        request.toFacultyName,
        request.venueName,
        request.date,
        request.timeSlot,
        request.reason,
        request.id,
        request.bookingId
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      return searchableText.includes(normalizedSearch);

    })
    .sort((a, b) => {

      // Show pending requests first.

      if (
        a.status === 'pending' &&
        b.status !== 'pending'
      ) {
        return -1;
      }

      if (
        a.status !== 'pending' &&
        b.status === 'pending'
      ) {
        return 1;
      }

      return (
        new Date(b.createdAt).getTime() -
        new Date(a.createdAt).getTime()
      );
    });

  // Check whether the original booking still
  // matches the pending transfer request.
  // Backend performs authoritative validation.

  const isBookingAvailable = (request) => {

    return bookings.some(booking =>

      booking.id === request.bookingId &&

      booking.facultyId === request.toFacultyId &&

      booking.venueId === request.venueId &&

      booking.date === request.date &&

      booking.timeSlotId === request.timeSlotId &&

      booking.status === 'confirmed'

    );
  };

  // Refresh application data.

  const handleRefresh = async () => {

    if (
      user?.role !== 'admin' ||
      actionLock.current
    ) {
      return;
    }

    actionLock.current = true;
    setRefreshing(true);

    try {

      await loadData();

    } catch (error) {

      toast.error(
        error?.message ||
        'Unable to refresh transfer requests.'
      );

    } finally {

      actionLock.current = false;
      setRefreshing(false);
    }
  };

  // Admin-only transfer decision.

  const handleDecision = async (request, status) => {

    if (user?.role !== 'admin') {

      toast.error(
        'Administrator access required.'
      );

      return;
    }

    if (actionLock.current) return;

    if (!['accepted', 'declined'].includes(status)) {

      toast.error('Invalid request status.');

      return;
    }

    if (request.status !== 'pending') {

      toast.error(
        'This request has already been processed.'
      );

      return;
    }

    if (
      status === 'accepted' &&
      !isBookingAvailable(request)
    ) {

      toast.error(
        'The original booking is no longer available for transfer. Refresh the data before continuing.'
      );

      return;
    }

    // Require explicit administrator confirmation.

    const confirmationMessage =
      status === 'accepted'

        ? `Approve this transfer request?\n\n` +
          `Venue: ${request.venueName}\n` +
          `Date: ${request.date}\n` +
          `Time: ${request.timeSlot}\n\n` +
          `Transfer from: ${request.toFacultyName}\n` +
          `Transfer to: ${request.fromFacultyName}\n\n` +
          `The existing booking will be transferred. Other pending requests for this booking will be declined.`

        : `Decline this transfer request?\n\n` +
          `Requested by: ${request.fromFacultyName}\n` +
          `Venue: ${request.venueName}\n` +
          `Date: ${request.date}\n\n` +
          `The existing booking will remain unchanged.`;

    if (!window.confirm(confirmationMessage)) {
      return;
    }

    actionLock.current = true;

    setProcessing({
      id: request.id,
      status
    });

    try {

      // Backend handles the ownership transfer,
      // request status and related notifications.

      await respondCompromiseRequest(
        request.id,
        status
      );

      if (status === 'accepted') {

        toast.success(
          'Transfer approved successfully.'
        );

      } else {

        toast.success(
          'Transfer request declined successfully.'
        );
      }

    } catch (error) {

      toast.error(
        error?.message ||
        'Unable to process the transfer request.'
      );

      // Refresh stale data after a booking conflict.

      if (
        error?.status === 409 ||
        error?.status === 404
      ) {

        try {
          await loadData();
        } catch (refreshError) {
          console.error(
            'Unable to refresh transfer data:',
            refreshError
          );
        }
      }

    } finally {

      actionLock.current = false;
      setProcessing(null);
    }
  };

  // Additional frontend role protection.

  if (!user) return null;

  if (user.role !== 'admin') {

    return (

      <div className="text-center py-16">

        <ShieldCheck className="h-12 w-12 mx-auto mb-4 text-destructive" />

        <h2 className="text-xl font-semibold">

          Access Denied

        </h2>

        <p className="text-sm text-muted-foreground mt-2">

          Only administrators can manage transfer requests.

        </p>

        <Button

          variant="outline"

          className="mt-4"

          onClick={() => navigate('/dashboard')}
        >

          Return to Dashboard

        </Button>

      </div>

    );
  }

  return (

    <div className="space-y-6 animate-fade-in max-w-5xl mx-auto">

      {/* PAGE HEADER */}

      <div className="flex items-start justify-between flex-wrap gap-3">

        <div>

          <h1 className="text-2xl font-heading font-bold text-foreground">

            Transfer Requests

          </h1>

          <p className="text-sm text-muted-foreground mt-1">

            Review and manage faculty slot transfer requests.

          </p>

        </div>

        <Button

          variant="outline"

          size="sm"

          disabled={refreshing || processing !== null}

          onClick={handleRefresh}
        >

          <RefreshCw

            className={`h-4 w-4 mr-2 ${
              refreshing ? 'animate-spin' : ''
            }`}
          />

          {refreshing ? 'Refreshing...' : 'Refresh'}

        </Button>

      </div>

      {/* ADMIN INFORMATION */}

      <div className="flex items-start gap-3 rounded-lg border border-primary/20 bg-primary/5 p-4">

        <ShieldCheck className="h-5 w-5 text-primary shrink-0 mt-0.5" />

        <div>

          <p className="text-sm font-semibold text-foreground">

            Administrator Approval Required

          </p>

          <p className="text-xs text-muted-foreground mt-1">

            Only administrators can approve or decline slot
            transfer requests. Approving a request transfers
            the existing booking to the requesting faculty member.

          </p>

        </div>

      </div>

      {/* STATISTICS CARDS */}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">

        {/* PENDING */}

        <Card className="shadow-card">

          <CardContent className="p-4 flex items-center justify-between">

            <div>

              <p className="text-sm text-muted-foreground">

                Pending

              </p>

              <p className="text-3xl font-bold text-warning mt-1">

                {pendingCount}

              </p>

            </div>

            <div className="h-11 w-11 rounded-lg bg-warning/10 flex items-center justify-center">

              <Clock className="h-5 w-5 text-warning" />

            </div>

          </CardContent>

        </Card>

        {/* ACCEPTED */}

        <Card className="shadow-card">

          <CardContent className="p-4 flex items-center justify-between">

            <div>

              <p className="text-sm text-muted-foreground">

                Accepted

              </p>

              <p className="text-3xl font-bold text-success mt-1">

                {acceptedCount}

              </p>

            </div>

            <div className="h-11 w-11 rounded-lg bg-success/10 flex items-center justify-center">

              <CalendarCheck className="h-5 w-5 text-success" />

            </div>

          </CardContent>

        </Card>

        {/* DECLINED */}

        <Card className="shadow-card">

          <CardContent className="p-4 flex items-center justify-between">

            <div>

              <p className="text-sm text-muted-foreground">

                Declined

              </p>

              <p className="text-3xl font-bold text-destructive mt-1">

                {declinedCount}

              </p>

            </div>

            <div className="h-11 w-11 rounded-lg bg-destructive/10 flex items-center justify-center">

              <X className="h-5 w-5 text-destructive" />

            </div>

          </CardContent>

        </Card>

      </div>

      {/* SEARCH BAR */}

      <div className="relative">

        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />

        <Input

          value={search}

          onChange={event => setSearch(event.target.value)}

          placeholder="Search faculty, venue, date or reason..."

          aria-label="Search transfer requests"

          className="pl-9 pr-10"
        />

        {search && (

          <button

            type="button"

            aria-label="Clear search"

            onClick={() => setSearch('')}

            className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
          >

            <X className="h-4 w-4" />

          </button>

        )}

      </div>

      {/* STATUS FILTERS */}

      <div className="flex flex-wrap gap-1 bg-muted p-1 rounded-lg">

        {FILTERS.map(filter => (

          <button

            key={filter.key}

            type="button"

            aria-pressed={activeFilter === filter.key}

            onClick={() => setActiveFilter(filter.key)}

            className={`flex-1 flex items-center justify-center gap-2 py-2 px-3 rounded-md text-sm font-medium transition-colors ${
              activeFilter === filter.key

                ? 'bg-card text-foreground shadow-sm'

                : 'text-muted-foreground hover:text-foreground'
            }`}
          >

            {filter.label}

            <span className="text-[10px] rounded-full bg-muted px-1.5 py-0.5">

              {counts[filter.key]}

            </span>

          </button>

        ))}

      </div>

      {/* RESULT COUNT */}

      <p className="text-xs text-muted-foreground">

        Showing {filteredRequests.length} of {compromiseRequests.length} requests

      </p>

      {/* EMPTY STATE */}

      {filteredRequests.length === 0 ? (

        <Card className="shadow-card">

          <CardContent className="text-center py-16">

            <ArrowLeftRight className="h-12 w-12 text-muted-foreground/30 mx-auto mb-4" />

            <h3 className="text-base font-semibold">

              No transfer requests found

            </h3>

            <p className="text-sm text-muted-foreground mt-2">

              {search

                ? 'Try searching with different keywords.'

                : activeFilter === 'pending'

                  ? 'No pending requests are currently displayed.'

                  : 'No requests match the selected status.'}

            </p>

            <Button

              variant="outline"

              size="sm"

              className="mt-4"

              onClick={() => {

                setSearch('');
                setActiveFilter('all');

              }}
            >

              View All Requests

            </Button>

          </CardContent>

        </Card>

      ) : (

        <div className="space-y-4">

          {filteredRequests.map(request => {

            const statusConfig =
              STATUS_CONFIG[request.status] || {
                label: 'Unknown',
                className: 'bg-muted text-muted-foreground border-border'
              };

            const isPending =
              request.status === 'pending';

            const bookingAvailable =
              isBookingAvailable(request);

            const isAccepting =
              processing?.id === request.id &&
              processing?.status === 'accepted';

            const isDeclining =
              processing?.id === request.id &&
              processing?.status === 'declined';

            return (

              <Card

                key={request.id}

                className={`shadow-card ${
                  isPending

                    ? 'border-l-4 border-l-warning'

                    : ''
                }`}
              >

                <CardContent className="p-4 sm:p-5 space-y-4">

                  {/* VENUE AND STATUS */}

                  <div className="flex items-start justify-between gap-3">

                    <div className="min-w-0">

                      <h3 className="text-base font-semibold text-foreground">

                        {request.venueName || 'Unknown Venue'}

                      </h3>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-2">

                        <span className="flex items-center gap-1.5 text-xs text-muted-foreground">

                          <Calendar className="h-3.5 w-3.5 shrink-0" />

                          {formatDate(request.date)}

                        </span>

                        <span className="flex items-center gap-1.5 text-xs text-muted-foreground">

                          <Clock className="h-3.5 w-3.5 shrink-0" />

                          {request.timeSlot || 'Time unavailable'}

                        </span>

                      </div>

                    </div>

                    <span

                      className={`px-2.5 py-1 rounded-full text-xs font-medium border shrink-0 ${statusConfig.className}`}
                    >

                      {statusConfig.label}

                    </span>

                  </div>

                  {/* TRANSFER PARTICIPANTS */}

                  <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] items-center gap-3 bg-muted/50 rounded-lg p-4">

                    <div className="min-w-0">

                      <p className="text-xs text-muted-foreground mb-1">

                        Original Booking Owner

                      </p>

                      <p className="text-sm font-semibold break-words">

                        {request.toFacultyName || 'Unknown Faculty'}

                      </p>

                    </div>

                    <div className="flex justify-center">

                      <ArrowRight className="h-5 w-5 text-muted-foreground rotate-90 sm:rotate-0" />

                    </div>

                    <div className="min-w-0">

                      <p className="text-xs text-muted-foreground mb-1">

                        Requested By

                      </p>

                      <p className="text-sm font-semibold text-primary break-words">

                        {request.fromFacultyName || 'Unknown Faculty'}

                      </p>

                    </div>

                  </div>

                  {/* REQUEST REASON */}

                  <div className="space-y-2">

                    <div className="flex items-center gap-2">

                      <MessageSquare className="h-4 w-4 text-muted-foreground" />

                      <p className="text-xs font-semibold">

                        Reason for Transfer

                      </p>

                    </div>

                    <div className="bg-muted/30 rounded-lg p-3 border border-border">

                      <p className="text-sm text-muted-foreground whitespace-pre-wrap break-words">

                        {request.reason || 'No reason provided.'}

                      </p>

                    </div>

                  </div>

                  {/* REQUEST DETAILS */}

                  <div className="text-xs text-muted-foreground space-y-1">

                    <p>

                      Submitted: {formatDateTime(request.createdAt)}

                    </p>

                    <p className="break-all">

                      Request ID: {request.id}

                    </p>

                    <p className="break-all">

                      Booking ID: {request.bookingId || 'Unavailable'}

                    </p>

                  </div>

                  {/* PENDING REQUEST ACTIONS */}

                  {isPending && (

                    <div className="space-y-3 pt-3 border-t border-border">

                      {!bookingAvailable && (

                        <div className="flex items-start gap-2 rounded-lg bg-destructive/5 border border-destructive/20 p-3">

                          <AlertTriangle className="h-4 w-4 text-destructive shrink-0 mt-0.5" />

                          <div>

                            <p className="text-xs font-semibold text-destructive">

                              Booking unavailable for transfer

                            </p>

                            <p className="text-xs text-muted-foreground mt-1">

                              The original booking is missing or no
                              longer matches this request in the loaded
                              data. Refresh before approving.

                            </p>

                          </div>

                        </div>

                      )}

                      <div className="flex flex-col sm:flex-row gap-2">

                        {/* APPROVE BUTTON */}

                        <Button

                          className="flex-1 bg-success hover:bg-success/90 text-success-foreground"

                          disabled={
                            processing !== null ||
                            refreshing ||
                            !bookingAvailable
                          }

                          onClick={() =>
                            handleDecision(
                              request,
                              'accepted'
                            )
                          }
                        >

                          {isAccepting ? (

                            <Loader2 className="h-4 w-4 mr-2 animate-spin" />

                          ) : (

                            <Check className="h-4 w-4 mr-2" />

                          )}

                          {isAccepting

                            ? 'Transferring...'

                            : 'Approve & Transfer'}

                        </Button>

                        {/* DECLINE BUTTON */}

                        <Button

                          variant="outline"

                          className="flex-1 text-destructive border-destructive/40 hover:bg-destructive/10"

                          disabled={
                            processing !== null ||
                            refreshing
                          }

                          onClick={() =>
                            handleDecision(
                              request,
                              'declined'
                            )
                          }
                        >

                          {isDeclining ? (

                            <Loader2 className="h-4 w-4 mr-2 animate-spin" />

                          ) : (

                            <X className="h-4 w-4 mr-2" />

                          )}

                          {isDeclining

                            ? 'Declining...'

                            : 'Decline Request'}

                        </Button>

                      </div>

                    </div>

                  )}

                  {/* ACCEPTED REQUEST */}

                  {request.status === 'accepted' && (

                    <div className="flex items-start gap-2 rounded-lg bg-success/10 border border-success/20 p-3">

                      <CalendarCheck className="h-4 w-4 text-success shrink-0 mt-0.5" />

                      <div>

                        <p className="text-xs font-semibold text-success">

                          Transfer Completed

                        </p>

                        <p className="text-xs text-muted-foreground mt-1">

                          The booking was transferred to{' '}
                          {request.fromFacultyName} when this
                          request was accepted.

                        </p>

                      </div>

                    </div>

                  )}

                  {/* DECLINED REQUEST */}

                  {request.status === 'declined' && (

                    <div className="flex items-start gap-2 rounded-lg bg-muted/50 border border-border p-3">

                      <X className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />

                      <div>

                        <p className="text-xs font-semibold">

                          Request Declined

                        </p>

                        <p className="text-xs text-muted-foreground mt-1">

                          No booking transfer was performed
                          for this request.

                        </p>

                      </div>

                    </div>

                  )}

                </CardContent>

              </Card>

            );

          })}

        </div>

      )}

    </div>

  );
}
