
import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { useApp } from '@/contexts/AppContext';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

import {
  MessageSquare,
  X,
  Wrench,
  SendHorizontal,
  CalendarCheck,
  Clock
} from 'lucide-react';

import { toast } from 'sonner';

const EQUIPMENT_ITEMS = [
  'Projector',
  'HDMI Cable',
  'Whiteboard Markers',
  'Duster',
  'Extension Board',
  'Sound System',
  'Mic/Podium',
  'Laptop Stand',
  'Recording Setup',
  'AC Remote',
  'Extra Chairs'
];

function toYMD(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');

  return `${year}-${month}-${day}`;
}

const EMPTY_FORM = {
  bookingId: '',
  venueId: '',
  date: '',
  timeSlot: '',
  selectedItems: [],
  customItem: ''
};

export default function RequestsPage() {

  const { user } = useAuth();

  const {
    compromiseRequests = [],
    createEquipmentRequest,
    equipmentRequests = [],
    bookings = [],
    venues = [],
    users = []
  } = useApp();

  const location = useLocation();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState('compromise');
  const [showEquipForm, setShowEquipForm] = useState(false);
  const [eForm, setEForm] = useState({ ...EMPTY_FORM });
  const [equipSubmitting, setEquipSubmitting] = useState(false);

  // Only upcoming confirmed bookings belonging
  // to the logged-in faculty member.

  const confirmedBookings = bookings.filter(
    booking =>
      booking.facultyId === user?.id &&
      booking.status === 'confirmed' &&
      booking.date >= toYMD(new Date())
  );

  // Handle equipment requests opened from My Bookings.

  useEffect(() => {

    const selected = location.state?.equipmentBooking;

    if (!selected || user?.role !== 'faculty') return;

    const matchingBooking = confirmedBookings.find(
      booking => booking.id === selected.bookingId
    );

    if (!matchingBooking) return;

    setEForm({
      bookingId: matchingBooking.id,
      venueId: matchingBooking.venueId,
      date: matchingBooking.date,
      timeSlot: matchingBooking.timeSlotLabel,
      selectedItems: [],
      customItem: ''
    });

    setActiveTab('equipment');
    setShowEquipForm(true);

    navigate(location.pathname, {
      replace: true,
      state: null
    });

  }, [
    location.state,
    location.pathname,
    user?.id,
    user?.role,
    bookings,
    navigate
  ]);

  // Incoming transfer requests.

  const incoming = compromiseRequests.filter(
    request => request.toFacultyId === user?.id
  );

  // Outgoing transfer requests.

  const outgoing = compromiseRequests.filter(
    request => request.fromFacultyId === user?.id
  );

  // Equipment requests belonging to this faculty.

  const myEquipRequests = equipmentRequests.filter(
    request => request.facultyId === user?.id
  );

  // Select an existing confirmed booking.

  const selectBooking = (bookingId) => {

    const booking = confirmedBookings.find(
      item => item.id === bookingId
    );

    if (!booking) {

      setEForm({
        ...EMPTY_FORM,
        selectedItems: []
      });

      return;
    }

    setEForm(form => ({
      ...form,
      bookingId: booking.id,
      venueId: booking.venueId,
      date: booking.date,
      timeSlot: booking.timeSlotLabel
    }));
  };

  // Open equipment request form.

  const openEquipmentForm = () => {

    if (user?.role !== 'faculty') return;

    setActiveTab('equipment');
    setShowEquipForm(true);

    setEForm({
      ...EMPTY_FORM,
      selectedItems: []
    });
  };

  // Select or remove an equipment item.

  const toggleItem = (item) => {

    setEForm(form => ({
      ...form,

      selectedItems: form.selectedItems.includes(item)

        ? form.selectedItems.filter(
            selected => selected !== item
          )

        : [...form.selectedItems, item]
    }));
  };

  // Submit equipment request.

  const handleSendEquipment = async () => {

    if (
      !user ||
      user.role !== 'faculty' ||
      equipSubmitting
    ) {
      return;
    }

    if (!eForm.bookingId) {

      toast.error(
        'Please select a confirmed booking.'
      );

      return;
    }

    const booking = confirmedBookings.find(
      item => item.id === eForm.bookingId
    );

    if (!booking) {

      toast.error(
        'This booking is no longer available. Please select another.'
      );

      return;
    }

    if (booking.date < toYMD(new Date())) {

      toast.error(
        'You cannot request equipment for a past date.'
      );

      return;
    }

    const items = [...new Set([
      ...eForm.selectedItems,

      ...(eForm.customItem.trim()
        ? [eForm.customItem.trim()]
        : [])
    ])];

    if (items.length === 0) {

      toast.error(
        'Please select at least one equipment item.'
      );

      return;
    }

    if (items.length > 50) {

      toast.error(
        'You can request a maximum of 50 equipment items.'
      );

      return;
    }

    if (items.some(item => item.length > 100)) {

      toast.error(
        'Each equipment item must be 100 characters or fewer.'
      );

      return;
    }

    const venue = venues.find(
      item => item.id === booking.venueId
    );

    if (!venue) {

      toast.error(
        'Selected venue was not found.'
      );

      return;
    }

    if (!venue.assignedStaff) {

      toast.error(
        'No support staff is assigned to this venue.'
      );

      return;
    }

    setEquipSubmitting(true);

    try {

      // Backend independently validates ownership,
      // booking status, venue, date and time.

      await createEquipmentRequest({
        bookingId: booking.id,
        venueId: booking.venueId,
        date: booking.date,
        timeSlot: booking.timeSlotLabel,
        items
      });

      toast.success(
        'Equipment request sent to support staff!'
      );

      setShowEquipForm(false);

      setEForm({
        ...EMPTY_FORM,
        selectedItems: []
      });

      setActiveTab('equipment');

    } catch (error) {

      toast.error(
        error?.message ||
        'Failed to send equipment request.'
      );

    } finally {

      setEquipSubmitting(false);
    }
  };

  // Transfer request status styling.

  const statusBadge = (status) => {

    if (status === 'accepted') {

      return 'bg-success/20 text-success border-success/30';
    }

    if (status === 'declined') {

      return 'bg-destructive/20 text-destructive border-destructive/30';
    }

    return 'bg-warning/20 text-warning border-warning/30';
  };

  // Equipment request status styling.

  const equipmentStatusBadge = (status) => {

    if (status === 'ready') {

      return 'bg-success/20 text-success border-success/30';
    }

    if (status === 'acknowledged') {

      return 'bg-primary/20 text-primary border-primary/30';
    }

    if (status === 'cancelled') {

      return 'bg-destructive/20 text-destructive border-destructive/30';
    }

    if (status === 'pending') {

      return 'bg-warning/20 text-warning border-warning/30';
    }

    return 'bg-muted text-muted-foreground border-border';
  };

  // Safe equipment status labels.

  const equipmentStatusLabel = (status) => {

    const labels = {
      pending: 'Pending',
      acknowledged: 'Acknowledged',
      ready: 'Ready',
      cancelled: 'Cancelled'
    };

    return Object.hasOwn(labels, status)
      ? labels[status]
      : 'Unknown';
  };

  // Request navigation tabs.

  const tabs = [
    {
      key: 'compromise',
      label: 'Slot Requests',

      count: incoming.filter(
        request => request.status === 'pending'
      ).length
    },

    {
      key: 'outgoing',
      label: 'My Requests',

      count: outgoing.filter(
        request => request.status === 'pending'
      ).length
    },

    {
      key: 'equipment',
      label: 'Equipment Requests',

      count: myEquipRequests.filter(
        request => request.status === 'pending'
      ).length
    }
  ];

  // Additional frontend role protection.
  // Backend authorization remains mandatory.

  if (!user) return null;

  if (user.role !== 'faculty') {

    return (
      <div className="text-center py-16">

        <p className="text-lg font-semibold">
          Access Denied
        </p>

        <p className="text-sm text-muted-foreground mt-2">
          This page is only available to faculty members.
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

    <div className="space-y-6 animate-fade-in max-w-2xl mx-auto">

      {/* PAGE HEADER */}

      <div className="flex items-center justify-between flex-wrap gap-3">

        <div>

          <h1 className="text-2xl font-heading font-bold text-foreground">
            Requests
          </h1>

          <p className="text-sm text-muted-foreground mt-1">
            Slot transfer requests & equipment setup
          </p>

        </div>

        <Button
          size="sm"
          className="gradient-primary text-primary-foreground"
          onClick={openEquipmentForm}
          disabled={equipSubmitting}
        >

          <Wrench className="mr-1.5 h-3.5 w-3.5" />

          Request Equipment

        </Button>

      </div>

      {/* REQUEST TABS */}

      <div className="flex gap-1 bg-muted p-1 rounded-lg">

        {tabs.map(tab => (

          <button
            key={tab.key}
            type="button"
            onClick={() => setActiveTab(tab.key)}
            className={`flex-1 flex items-center justify-center gap-2 py-2 px-3 rounded-md text-sm font-medium transition-colors ${
              activeTab === tab.key

                ? 'bg-card text-foreground shadow-sm'

                : 'text-muted-foreground hover:text-foreground'
            }`}
          >

            {tab.label}

            {tab.count > 0 && (

              <span className="h-4 w-4 rounded-full bg-primary text-primary-foreground text-[10px] flex items-center justify-center font-bold">

                {tab.count}

              </span>

            )}

          </button>

        ))}

      </div>

      {/* INCOMING SLOT REQUESTS */}

      {activeTab === 'compromise' && (

        <div className="space-y-3">

          {incoming.length === 0 ? (

            <div className="text-center py-12">

              <MessageSquare className="h-10 w-10 text-muted-foreground/30 mx-auto mb-3" />

              <p className="text-muted-foreground text-sm">
                No slot requests from other faculty.
              </p>

            </div>

          ) : (

            incoming.map(request => (

              <Card
                key={request.id}
                className={`shadow-card ${
                  request.status === 'pending'

                    ? 'border-l-4 border-l-warning'

                    : ''
                }`}
              >

                <CardContent className="p-4">

                  <div className="flex items-start justify-between gap-2 mb-3">

                    <div className="min-w-0">

                      <p className="text-sm font-semibold text-foreground">
                        {request.fromFacultyName}
                      </p>

                      <p className="text-xs text-muted-foreground">

                        wants your slot:{' '}

                        <strong>
                          {request.venueName}
                        </strong>

                        {' \u2022 '}

                        {request.date}

                        {' \u2022 '}

                        {request.timeSlot}

                      </p>

                    </div>

                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-medium border capitalize shrink-0 ${
                        statusBadge(request.status)
                      }`}
                    >

                      {request.status}

                    </span>

                  </div>

                  {/* REQUEST REASON */}

                  <div className="p-3 bg-muted/50 rounded-lg mb-3">

                    <p className="text-xs text-muted-foreground italic break-words">

                      "{request.reason}"

                    </p>

                  </div>

                  {/* ADMIN APPROVAL REQUIRED */}

                  {request.status === 'pending' && (

                    <div className="flex items-start gap-2 p-3 rounded-lg bg-warning/10 border border-warning/20">

                      <Clock className="h-4 w-4 text-warning shrink-0 mt-0.5" />

                      <div>

                        <p className="text-xs font-semibold text-warning">

                          Awaiting Admin Approval

                        </p>

                        <p className="text-xs text-muted-foreground mt-1">

                          This transfer request is under
                          administrative review. Only an
                          administrator can approve or
                          decline this request.

                        </p>

                      </div>

                    </div>

                  )}

                  {/* ACCEPTED REQUEST */}

                  {request.status === 'accepted' && (

                    <p className="text-xs text-success font-medium flex items-center gap-1">

                      <CalendarCheck className="h-3.5 w-3.5 shrink-0" />

                      Slot transferred to {request.fromFacultyName}

                    </p>

                  )}

                  {/* DECLINED REQUEST */}

                  {request.status === 'declined' && (

                    <p className="text-xs text-muted-foreground flex items-center gap-1">

                      <X className="h-3.5 w-3.5 shrink-0" />

                      Transfer request declined

                    </p>

                  )}

                </CardContent>

              </Card>

            ))

          )}

        </div>

      )}

      {/* OUTGOING SLOT REQUESTS */}

      {activeTab === 'outgoing' && (

        <div className="space-y-3">

          {outgoing.length === 0 ? (

            <div className="text-center py-12">

              <Clock className="h-10 w-10 text-muted-foreground/30 mx-auto mb-3" />

              <p className="text-muted-foreground text-sm">

                You haven't sent any slot requests yet.

              </p>

              <p className="text-xs text-muted-foreground mt-1">

                Click on an occupied slot in Book Venue to request it.

              </p>

            </div>

          ) : (

            outgoing.map(request => (

              <Card
                key={request.id}
                className="shadow-card"
              >

                <CardContent className="p-4">

                  <div className="flex items-start justify-between gap-2 mb-2">

                    <div className="min-w-0">

                      <p className="text-sm font-semibold text-foreground">

                        Request to {request.toFacultyName}

                      </p>

                      <p className="text-xs text-muted-foreground">

                        <strong>
                          {request.venueName}
                        </strong>

                        {' \u2022 '}

                        {request.date}

                        {' \u2022 '}

                        {request.timeSlot}

                      </p>

                    </div>

                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-medium border capitalize shrink-0 ${
                        statusBadge(request.status)
                      }`}
                    >

                      {request.status}

                    </span>

                  </div>

                  {/* REQUEST REASON */}

                  <div className="p-3 bg-muted/50 rounded-lg">

                    <p className="text-xs text-muted-foreground break-words">

                      Your reason:{' '}

                      <span className="italic">

                        "{request.reason}"

                      </span>

                    </p>

                  </div>

                  {/* PENDING ADMIN DECISION */}

                  {request.status === 'pending' && (

                    <div className="flex items-start gap-2 p-3 mt-3 rounded-lg bg-warning/10 border border-warning/20">

                      <Clock className="h-4 w-4 text-warning shrink-0 mt-0.5" />

                      <div>

                        <p className="text-xs font-semibold text-warning">

                          Awaiting Admin Approval

                        </p>

                        <p className="text-xs text-muted-foreground mt-1">

                          Your transfer request has been
                          submitted. An administrator will
                          review your request.

                        </p>

                      </div>

                    </div>

                  )}

                  {/* ACCEPTED REQUEST */}

                  {request.status === 'accepted' && (

                    <div className="mt-3 space-y-2">

                      <p className="text-xs text-success font-medium flex items-center gap-1">

                        <CalendarCheck className="h-3.5 w-3.5 shrink-0" />

                        Slot transferred to you.

                      </p>

                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => navigate('/my-bookings')}
                      >

                        View My Bookings

                      </Button>

                    </div>

                  )}

                  {/* DECLINED REQUEST */}

                  {request.status === 'declined' && (

                    <p className="text-xs text-muted-foreground mt-3 flex items-center gap-1">

                      <X className="h-3.5 w-3.5 shrink-0" />

                      Your transfer request was declined.

                    </p>

                  )}

                </CardContent>

              </Card>

            ))

          )}

        </div>

      )}

      {/* EQUIPMENT REQUESTS */}

      {activeTab === 'equipment' && (

        <div className="space-y-3">

          {myEquipRequests.length === 0 ? (

            <div className="text-center py-12">

              <Wrench className="h-10 w-10 text-muted-foreground/30 mx-auto mb-3" />

              <p className="text-muted-foreground text-sm">

                No equipment requests yet.

              </p>

            </div>

          ) : (

            myEquipRequests.map(request => {

              const staff = users.find(
                item => item.id === request.staffId
              );

              return (

                <Card
                  key={request.id}
                  className="shadow-card"
                >

                  <CardContent className="p-4">

                    <div className="flex items-start justify-between gap-2 mb-1">

                      <p className="font-semibold text-sm">

                        {request.venueName}

                      </p>

                      {/* SAFE EQUIPMENT STATUS BADGE */}

                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-medium border shrink-0 ${
                          equipmentStatusBadge(request.status)
                        }`}
                      >

                        {equipmentStatusLabel(request.status)}

                      </span>

                    </div>

                    <p className="text-xs text-muted-foreground">

                      {request.date}

                      {' \u2022 '}

                      {request.timeSlot || 'Time not specified'}

                    </p>

                    <p className="text-xs mt-1 break-words">

                      Items: {request.items?.join(', ')}

                    </p>

                    {staff && (

                      <p className="text-xs text-muted-foreground mt-0.5">

                        Staff: {staff.name}

                      </p>

                    )}

                    {request.notes && (

                      <p className="text-xs text-muted-foreground mt-1 italic break-words">

                        {request.notes}

                      </p>

                    )}

                    {/* CANCELLED EQUIPMENT INFORMATION */}

                    {request.status === 'cancelled' && (

                      <div className="flex items-start gap-2 mt-3 p-3 rounded-lg bg-destructive/10 border border-destructive/20">

                        <X className="h-4 w-4 text-destructive shrink-0 mt-0.5" />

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

                  </CardContent>

                </Card>

              );

            })

          )}

        </div>

      )}

      {/* EQUIPMENT REQUEST FORM */}

      {showEquipForm && (

        <Card className="shadow-card border-primary/30">

          <CardContent className="p-4 space-y-3">

            {/* FORM HEADER */}

            <div className="flex items-center justify-between">

              <p className="text-sm font-semibold">

                Request Equipment from Support Staff

              </p>

              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7"
                disabled={equipSubmitting}
                aria-label="Close equipment request form"
                onClick={() => setShowEquipForm(false)}
              >

                <X className="h-4 w-4" />

              </Button>

            </div>

            {/* SELECT CONFIRMED BOOKING */}

            <div className="space-y-2">

              <Label htmlFor="equipment-booking">

                Select Confirmed Booking *

              </Label>

              <select
                id="equipment-booking"
                className="w-full border border-border rounded-md px-3 py-2 text-sm bg-background text-foreground"
                value={eForm.bookingId}
                disabled={equipSubmitting}
                onChange={event =>
                  selectBooking(event.target.value)
                }
              >

                <option value="">

                  Select your booking

                </option>

                {confirmedBookings.map(booking => (

                  <option
                    key={booking.id}
                    value={booking.id}
                  >

                    {booking.venueName}

                    {' | '}

                    {booking.date}

                    {' | '}

                    {booking.timeSlotLabel}

                  </option>

                ))}

              </select>

              {confirmedBookings.length === 0 && (

                <p className="text-xs text-destructive">

                  You have no upcoming confirmed bookings.
                  Please book a venue first.

                </p>

              )}

            </div>

            {/* AUTO-FILLED VENUE */}

            <div className="space-y-2">

              <Label htmlFor="equipment-venue">

                Venue

              </Label>

              <Input
                id="equipment-venue"
                value={
                  venues.find(
                    venue => venue.id === eForm.venueId
                  )?.name || ''
                }
                placeholder="Automatically filled from booking"
                readOnly
                className="bg-muted/50"
              />

            </div>

            {/* AUTO-FILLED DATE */}

            <div className="space-y-2">

              <Label htmlFor="equipment-date">

                Booking Date

              </Label>

              <Input
                id="equipment-date"
                type="date"
                value={eForm.date}
                readOnly
                className="bg-muted/50"
              />

            </div>

            {/* AUTO-FILLED TIME SLOT */}

            <div className="space-y-2">

              <Label htmlFor="equipment-timeslot">

                Booking Time Slot

              </Label>

              <Input
                id="equipment-timeslot"
                value={eForm.timeSlot}
                placeholder="Automatically filled from booking"
                readOnly
                className="bg-muted/50"
              />

            </div>

            {/* EQUIPMENT SELECTION */}

            <div className="space-y-2">

              <Label>

                Select Equipment *

              </Label>

              <div className="flex flex-wrap gap-1.5">

                {EQUIPMENT_ITEMS.map(item => (

                  <button
                    key={item}
                    type="button"
                    disabled={equipSubmitting}
                    aria-pressed={
                      eForm.selectedItems.includes(item)
                    }
                    onClick={() => toggleItem(item)}
                    className={`text-xs px-2.5 py-1 rounded-full border transition-colors ${
                      eForm.selectedItems.includes(item)

                        ? 'bg-primary text-primary-foreground border-primary'

                        : 'bg-muted text-muted-foreground border-border hover:bg-accent'
                    }`}
                  >

                    {item}

                  </button>

                ))}

              </div>

            </div>

            {/* CUSTOM EQUIPMENT */}

            <div className="space-y-2">

              <Label htmlFor="equipment-custom-item">

                Other Requirements (Optional)

              </Label>

              <Input
                id="equipment-custom-item"
                placeholder="Any other requirement..."
                value={eForm.customItem}
                maxLength={100}
                disabled={equipSubmitting}
                onChange={event =>

                  setEForm(form => ({
                    ...form,
                    customItem: event.target.value
                  }))

                }
              />

              <p className="text-[10px] text-muted-foreground text-right">

                {eForm.customItem.length}/100 characters

              </p>

            </div>

            {/* SUBMIT EQUIPMENT REQUEST */}

            <Button
              className="w-full gradient-primary text-primary-foreground"
              disabled={
                equipSubmitting ||
                !eForm.bookingId ||
                confirmedBookings.length === 0 ||
                (
                  eForm.selectedItems.length === 0 &&
                  !eForm.customItem.trim()
                )
              }
              onClick={handleSendEquipment}
            >

              <SendHorizontal className="mr-2 h-4 w-4" />

              {equipSubmitting

                ? 'Sending Request...'

                : 'Send Equipment Request'}

            </Button>

          </CardContent>

        </Card>

      )}

    </div>

  );
}
