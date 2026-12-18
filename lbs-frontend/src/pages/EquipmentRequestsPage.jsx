
import { useRef, useState } from 'react';

import { useAuth } from '@/contexts/AuthContext';
import { useApp } from '@/contexts/AppContext';

import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

import {
  Wrench,
  CheckCircle2,
  ThumbsUp,
  XCircle,
  Loader2,
  RefreshCw
} from 'lucide-react';

import { toast } from 'sonner';

const STATUS_CONFIG = {
  pending: {
    label: 'Pending',
    variant: 'outline',
    color: 'text-warning',
    border: 'border-l-4 border-l-warning'
  },

  acknowledged: {
    label: 'Acknowledged',
    variant: 'secondary',
    color: 'text-primary',
    border: 'border-l-4 border-l-primary'
  },

  ready: {
    label: 'Ready',
    variant: 'default',
    color: 'text-success',
    border: 'border-l-4 border-l-success'
  },

  cancelled: {
    label: 'Cancelled',
    variant: 'destructive',
    color: 'text-destructive',
    border: 'border-l-4 border-l-destructive'
  }
};

const UNKNOWN_STATUS = {
  label: 'Unknown',
  variant: 'outline',
  color: 'text-muted-foreground',
  border: ''
};

export default function EquipmentRequestsPage() {

  const { user } = useAuth();

  const {
    equipmentRequests = [],
    updateEquipmentRequest,
    users = [],
    loadData
  } = useApp();

  const [processingId, setProcessingId] = useState(null);

  const actionLock = useRef(false);

  if (!user) return null;

  const isAdmin = user.role === 'admin';
  const isStaff = user.role === 'staff';

  if (!isAdmin && !isStaff) {
    return (
      <div className="text-center py-16">

        <p className="text-lg font-semibold">
          Access Denied
        </p>

        <p className="text-sm text-muted-foreground mt-2">
          This page is only available to support staff
          and administrators.
        </p>

      </div>
    );
  }

  // Administrators can view all equipment requests.
  // Support staff can only view assigned requests.
  // Backend authorization remains mandatory.

  const requests = equipmentRequests.filter(
    request =>
      isAdmin || request.staffId === user.id
  );

  const handleStatusUpdate = async (
    requestId,
    nextStatus
  ) => {

    if (actionLock.current) return;

    const request = requests.find(
      item => item.id === requestId
    );

    if (!request) {
      toast.error('Equipment request not found.');
      return;
    }

    const allowedNextStatus = {
      pending: 'acknowledged',
      acknowledged: 'ready'
    };

    if (
      allowedNextStatus[request.status] !== nextStatus
    ) {
      toast.error('This status update is not allowed.');
      return;
    }

    actionLock.current = true;
    setProcessingId(requestId);

    try {

      // Wait for the backend transaction to succeed.
      // Existing notes are preserved.

      await updateEquipmentRequest(
        requestId,
        nextStatus
      );

      if (nextStatus === 'acknowledged') {

        toast.success(
          'Request acknowledged. Faculty has been notified.'
        );

      } else {

        toast.success(
          'Marked as ready! Faculty has been notified.'
        );
      }

    } catch (error) {

      toast.error(
        error?.message ||
        'Failed to update equipment request.'
      );

      // The request may have been cancelled or changed
      // by another user. Refresh authoritative data.

      if (
        error?.status === 409 ||
        error?.status === 404 ||
        error?.status === 403
      ) {

        try {
          await loadData();
        } catch (refreshError) {
          console.error(
            'Failed to refresh equipment requests:',
            refreshError
          );
        }
      }

    } finally {

      actionLock.current = false;
      setProcessingId(null);
    }
  };

  const handleRefresh = async () => {

    if (actionLock.current) return;

    actionLock.current = true;
    setProcessingId('__refresh__');

    try {

      await loadData();

    } catch (error) {

      toast.error(
        error?.message ||
        'Failed to refresh equipment requests.'
      );

    } finally {

      actionLock.current = false;
      setProcessingId(null);
    }
  };

  const isBusy = processingId !== null;

  const statusCounts = Object.entries(
    STATUS_CONFIG
  ).map(([status, config]) => ({

    status,

    label: config.label,

    color: config.color,

    count: requests.filter(
      request => request.status === status
    ).length

  }));

  return (

    <div className="space-y-6 animate-fade-in max-w-3xl mx-auto">

      {/* PAGE HEADER */}

      <div className="flex items-start justify-between gap-3 flex-wrap">

        <div>

          <h1 className="text-2xl font-heading font-bold text-foreground">
            Equipment Requests
          </h1>

          <p className="text-sm text-muted-foreground mt-1">

            {isAdmin
              ? 'Manage all faculty equipment and setup requests'
              : 'Manage your assigned equipment and setup requests'}

          </p>

        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={isBusy}
          onClick={handleRefresh}
          aria-label="Refresh equipment requests"
        >

          <RefreshCw
            className={`h-4 w-4 mr-2 ${
              processingId === '__refresh__'
                ? 'animate-spin'
                : ''
            }`}
          />

          Refresh

        </Button>

      </div>

      {/* STATUS COUNTERS */}

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">

        {statusCounts.map(item => (

          <Card key={item.status}>

            <CardContent className="p-4">

              <p className="text-xs text-muted-foreground">

                {item.label}

              </p>

              <p className={`text-2xl font-bold mt-1 ${item.color}`}>

                {item.count}

              </p>

            </CardContent>

          </Card>

        ))}

      </div>

      {/* TOTAL REQUESTS */}

      <p className="text-sm text-muted-foreground">

        Total equipment requests: {requests.length}

      </p>

      {/* EMPTY STATE */}

      {requests.length === 0 ? (

        <div className="text-center py-16">

          <Wrench className="h-12 w-12 text-muted-foreground/30 mx-auto mb-3" />

          <p className="text-muted-foreground">

            {isAdmin
              ? 'No equipment requests found.'
              : 'No equipment requests assigned to you.'}

          </p>

        </div>

      ) : (

        <div className="space-y-3">

          {requests.map(request => {

            const config =
              STATUS_CONFIG[request.status] ||
              UNKNOWN_STATUS;

            const faculty = users.find(
              item => item.id === request.facultyId
            );

            const staff = users.find(
              item => item.id === request.staffId
            );

            const isProcessing =
              processingId === request.id;

            return (

              <Card
                key={request.id}
                className={`shadow-card ${config.border}`}
              >

                <CardContent className="p-4">

                  <div className="flex flex-col sm:flex-row items-start justify-between gap-3">

                    <div className="flex-1 min-w-0">

                      {/* FACULTY AND STATUS */}

                      <div className="flex items-center gap-2 flex-wrap mb-1">

                        <p className="text-sm font-semibold text-foreground break-words">

                          {request.facultyName ||
                            faculty?.name ||
                            'Unknown faculty'}

                        </p>

                        <Badge
                          variant={config.variant}
                          className="text-[10px]"
                        >

                          {config.label}

                        </Badge>

                      </div>

                      {/* BOOKING DETAILS */}

                      <p className="text-xs text-muted-foreground break-words">

                        {request.venueName}
                        {' • '}
                        {request.date}
                        {' • '}
                        {request.timeSlot}

                      </p>

                      {faculty && (
                        <p className="text-xs text-muted-foreground mt-1 break-words">

                          {faculty.phone || faculty.email}

                        </p>
                      )}

                      {/* ADMIN STAFF INFORMATION */}

                      {isAdmin && (

                        <p className="text-xs text-muted-foreground mt-1">

                          Assigned staff:{' '}

                          {staff?.name ||
                            request.staffId ||
                            'Unassigned'}

                        </p>

                      )}

                      {/* EQUIPMENT ITEMS */}

                      <div className="flex flex-wrap gap-1 mt-2">

                        {(Array.isArray(request.items)
                          ? request.items
                          : []
                        ).map((item, index) => (

                          <span
                            key={`${item}-${index}`}
                            className="text-[10px] px-1.5 py-0.5 bg-accent text-accent-foreground rounded font-medium break-all"
                          >

                            {item}

                          </span>

                        ))}

                      </div>

                      {/* EXISTING NOTES */}

                      {request.notes && (

                        <p className="text-xs text-muted-foreground mt-2 italic whitespace-pre-wrap break-words">

                          {request.notes}

                        </p>

                      )}

                      {/* CANCELLED INFORMATION */}

                      {request.status === 'cancelled' && (

                        <div className="flex items-start gap-2 mt-3 p-2.5 rounded-md bg-destructive/10 border border-destructive/20">

                          <XCircle className="h-4 w-4 text-destructive shrink-0 mt-0.5" />

                          <div>

                            <p className="text-xs font-semibold text-destructive">

                              Equipment Request Cancelled

                            </p>

                            <p className="text-xs text-muted-foreground mt-1">

                              The associated booking was cancelled.
                              Equipment setup is no longer required.

                            </p>

                          </div>

                        </div>

                      )}

                    </div>

                    {/* AVAILABLE ACTIONS */}

                    <div className="flex flex-col gap-1.5 shrink-0">

                      {request.status === 'pending' && (

                        <Button
                          type="button"
                          size="sm"
                          disabled={isBusy}
                          onClick={() =>
                            handleStatusUpdate(
                              request.id,
                              'acknowledged'
                            )
                          }
                        >

                          {isProcessing ? (

                            <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" />

                          ) : (

                            <ThumbsUp className="h-3.5 w-3.5 mr-1" />

                          )}

                          {isProcessing
                            ? 'Updating...'
                            : 'Acknowledge'}

                        </Button>

                      )}

                      {request.status === 'acknowledged' && (

                        <Button
                          type="button"
                          size="sm"
                          disabled={isBusy}
                          className="bg-success hover:bg-success/90 text-success-foreground"
                          onClick={() =>
                            handleStatusUpdate(
                              request.id,
                              'ready'
                            )
                          }
                        >

                          {isProcessing ? (

                            <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" />

                          ) : (

                            <CheckCircle2 className="h-3.5 w-3.5 mr-1" />

                          )}

                          {isProcessing
                            ? 'Updating...'
                            : 'Mark Ready'}

                        </Button>

                      )}

                      {request.status === 'ready' && (

                        <div className="flex items-center gap-1 text-success text-xs font-medium">

                          <CheckCircle2 className="h-3.5 w-3.5" />

                          Done

                        </div>

                      )}

                      {request.status === 'cancelled' && (

                        <div className="flex items-center gap-1 text-destructive text-xs font-medium">

                          <XCircle className="h-3.5 w-3.5" />

                          Cancelled

                        </div>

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
