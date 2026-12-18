
const router = require('express').Router();
const mongoose = require('mongoose');
const { randomUUID } = require('node:crypto');

const EquipmentRequest = require('../models/EquipmentRequest');
const Notification = require('../models/Notification');
const Booking = require('../models/Booking');
const Venue = require('../models/Venue');
const User = require('../models/User');
const auth = require('../middleware/auth');

router.use(auth);

const newId = (prefix) => `${prefix}-${randomUUID()}`;

const normalize = (value) =>
  String(value || '')
    .replace(/\s+/g, ' ')
    .replace(/[–—]/g, '-')
    .trim()
    .toLowerCase();

const validDate = (value) => {
  if (
    typeof value !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value)
  ) {
    return false;
  }

  const [year, month, day] = value.split('-').map(Number);

  const parsed = new Date(
    Date.UTC(year, month - 1, day)
  );

  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  );
};

// Today's date in the institution's timezone.
const getToday = () => {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(new Date());

  const values = Object.fromEntries(
    parts.map(part => [part.type, part.value])
  );

  return `${values.year}-${values.month}-${values.day}`;
};

// Centralized error handling.
const fail = (status, message) => {
  const error = new Error(message);
  error.status = status;
  throw error;
};

const sendError = (res, error) => {
  if (error.status) {
    return res.status(error.status).json({
      error: error.message
    });
  }

  if (error.code === 11000) {
    return res.status(409).json({
      error:
        'A pending equipment request already exists for this booking'
    });
  }

  if (error.name === 'ValidationError') {
    return res.status(400).json({
      error: 'Invalid equipment request data'
    });
  }

  console.error('Equipment request error:', error);

  return res.status(500).json({
    error: 'Unable to process equipment request'
  });
};

router.get('/', async (req, res) => {
  try {
    const { role, id } = req.user;

    let query;

    if (role === 'admin') {
      query = {};

    } else if (role === 'staff') {
      query = { staffId: id };

    } else if (role === 'faculty') {
      query = { facultyId: id };

    } else {
      return res.status(403).json({
        error: 'Access denied'
      });
    }

    const requests = await EquipmentRequest.find(
      query,
      { __v: 0 }
    )
      .sort({ createdAt: -1 })
      .lean();

    return res.json(requests);

  } catch (error) {
    return sendError(res, error);
  }
});

router.post('/', async (req, res) => {
  let session;
  try {

    // Only faculty can create equipment requests.
    if (req.user.role !== 'faculty') {
      return res.status(403).json({
        error: 'Only faculty can request equipment'
      });
    }

    const {
      bookingId,
      venueId,
      date,
      timeSlot,
      items,
      notes
    } = req.body || {};


    // Validate venue, date, time and equipment.
    if (
      typeof venueId !== 'string' ||
      !venueId.trim() ||
      venueId.trim().length > 150 ||
      !validDate(date) ||
      typeof timeSlot !== 'string' ||
      !timeSlot.trim() ||
      timeSlot.trim().length > 100 ||
      !Array.isArray(items) ||
      items.length === 0 ||
      items.length > 50 ||
      items.some(
        item =>
          typeof item !== 'string' ||
          !item.trim() ||
          item.trim().length > 100
      )
    ) {
      return res.status(400).json({
        error:
          'Valid venue, date, time slot and equipment items are required'
      });
    }


    // Booking ID is now mandatory.
    if (
      typeof bookingId !== 'string' ||
      !bookingId.trim() ||
      bookingId.trim().length > 150
    ) {
      return res.status(400).json({
        error: 'Valid booking ID is required'
      });
    }


    // Validate notes.
    if (
      notes !== undefined &&
      (
        typeof notes !== 'string' ||
        notes.length > 2000
      )
    ) {
      return res.status(400).json({
        error:
          'Notes must be a string of 2000 characters or fewer'
      });
    }


    const today = getToday();

    if (date < today) {
      return res.status(400).json({
        error:
          'Cannot request equipment for a past booking'
      });
    }


    session = await mongoose.startSession();

    let createdRequest;

    await session.withTransaction(async () => {

      // Revalidate date on every transaction attempt.
      if (date < getToday()) {
        fail(
          400,
          'Cannot request equipment for a past booking'
        );
      }

      const faculty = await User.findOne({
        id: req.user.id,
        role: 'faculty'
      }).session(session);

      if (!faculty) {
        fail(403, 'Faculty account not found');
      }

      const venue = await Venue.findOne({
        id: venueId.trim()
      }).session(session);

      if (!venue) {
        fail(404, 'Venue not found');
      }

      if (!venue.assignedStaff) {
        fail(
          400,
          'No support staff is assigned to this venue'
        );
      }

      const staff = await User.findOne({
        id: venue.assignedStaff,
        role: 'staff'
      }).session(session);

      if (!staff) {
        fail(
          400,
          'Assigned support staff account not found'
        );
      }

      // Verify ownership and write to the shared
      // booking document inside the transaction.
      const booking = await Booking.findOneAndUpdate(
        {
          id: bookingId.trim(),
          venueId: venue.id,
          date,
          facultyId: faculty.id,
          status: 'confirmed'
        },
        {
          $inc: {
            revision: 1
          }
        },
        {
          returnDocument: "after",
          session
        }
      );

      if (
        !booking ||
        normalize(booking.timeSlotLabel) !==
          normalize(timeSlot)
      ) {
        fail(
          403,
          'No matching confirmed booking found for this venue, date and time'
        );
      }

      // Prevent duplicate pending requests.
      const existingRequest = await EquipmentRequest.exists({
        facultyId: faculty.id,
        bookingId: booking.id,
        status: 'pending'
      }).session(session);

      if (existingRequest) {
        fail(
          409,
          'You already have a pending equipment request for this booking'
        );
      }

      const cleanItems = [
        ...new Set(
          items.map(item => item.trim())
        )
      ];

      const createdAt = new Date().toISOString();

      // Create equipment within the same transaction.
      const [eReq] = await EquipmentRequest.create(
        [
          {
            id: newId('er'),

            bookingId: booking.id,

            facultyId: faculty.id,
            facultyName: faculty.name,

            originalFacultyId: faculty.id,
            originalFacultyName: faculty.name,
            lastTransferredAt: null,

            venueId: venue.id,
            venueName: venue.name,

            staffId: staff.id,

            items: cleanItems,

            date: booking.date,
            timeSlot: booking.timeSlotLabel,

            status: 'pending',

            notes:
              typeof notes === 'string'
                ? notes.trim()
                : '',

            createdAt
          }
        ],
        { session }
      );

      // Notification and equipment creation are atomic.
      await Notification.create(
        [
          {
            id: newId('n'),

            userId: staff.id,

            title: 'Equipment Request',

            message:
              `${faculty.name} needs equipment setup in ` +
              `${venue.name} on ${booking.date} ` +
              `(${booking.timeSlotLabel}).`,

            type: 'equipment',

            read: false,

            createdAt
          }
        ],
        { session }
      );

      createdRequest = eReq.toObject();
    });

    // Respond only after successful commit.
    return res.status(201).json(createdRequest);

  } catch (error) {
    return sendError(res, error);

  } finally {
    if (session) {
      await session.endSession();
    }
  }
});

router.put('/:id', async (req, res) => {

  let session;

  try {

    // Only staff and administrators can update.
    if (
      req.user.role !== 'staff' &&
      req.user.role !== 'admin'
    ) {
      fail(
        403,
        'Only assigned staff or admins can update equipment requests'
      );
    }

    // Validate request ID.
    if (
      typeof req.params.id !== 'string' ||
      !req.params.id.trim() ||
      req.params.id.length > 150
    ) {
      fail(400, 'Invalid equipment request ID');
    }

    const { status, notes } = req.body || {};

    // Cancellation is controlled by booking cancellation.
    if (!['acknowledged', 'ready'].includes(status)) {
      fail(
        400,
        'Status must be acknowledged or ready'
      );
    }

    // Validate notes.
    if (
      notes !== undefined &&
      (
        typeof notes !== 'string' ||
        notes.length > 2000
      )
    ) {
      fail(
        400,
        'Notes must be a string of 2000 characters or fewer'
      );
    }

    session = await mongoose.startSession();

    let updatedRequest;

    await session.withTransaction(async () => {

      const eReq = await EquipmentRequest.findOne({
        id: req.params.id
      }).session(session);

      if (!eReq) {
        fail(404, 'Equipment request not found');
      }

      // Staff can only update assigned requests.
      if (
        req.user.role === 'staff' &&
        eReq.staffId !== req.user.id
      ) {
        fail(
          403,
          'This equipment request is not assigned to you'
        );
      }

      // Ready and cancelled are terminal statuses
      // for this endpoint.
      const allowedNext = {
        pending: 'acknowledged',
        acknowledged: 'ready'
      };

      if (allowedNext[eReq.status] !== status) {
        fail(
          409,
          `Cannot change status from ${eReq.status} to ${status}`
        );
      }

      // Do not guess the booking for legacy records.
      if (!eReq.bookingId) {
        fail(
          409,
          'Equipment request has no linked booking'
        );
      }

      // Write to the shared booking document.
      const booking = await Booking.findOneAndUpdate(
        {
          id: eReq.bookingId,
          facultyId: eReq.facultyId,
          venueId: eReq.venueId,
          date: eReq.date,
          status: 'confirmed'
        },
        {
          $inc: {
            revision: 1
          }
        },
        {
          returnDocument: "after",
          session
        }
      );

      // Verify ownership and schedule consistency.
      if (
        !booking ||
        normalize(booking.timeSlotLabel) !==
          normalize(eReq.timeSlot)
      ) {
        fail(
          409,
          'Linked booking is no longer confirmed or consistent'
        );
      }

      // Update equipment within the same transaction.
      const updated = await EquipmentRequest.findOneAndUpdate(
        {
          id: eReq.id,
          bookingId: booking.id,
          facultyId: booking.facultyId,
          status: eReq.status,

          ...(req.user.role === 'staff'
            ? { staffId: req.user.id }
            : {})
        },
        {
          $set: {
            status,

            ...(notes !== undefined
              ? { notes: notes.trim() }
              : {})
          }
        },
        {
          returnDocument: "after",
          runValidators: true,
          session
        }
      );

      if (!updated) {
        fail(
          409,
          'Request was already modified by another user'
        );
      }

      const statusMsg = {
        acknowledged:
          'acknowledged your equipment request',

        ready:
          'marked your equipment as ready'
      };

      // Notify the current booking owner atomically.
      await Notification.create(
        [
          {
            id: newId('n'),

            userId: booking.facultyId,

            title: 'Equipment Update',

            message:
              `Support staff has ${statusMsg[status]} ` +
              `for ${updated.venueName} on ${updated.date} ` +
              `(${updated.timeSlot}).`,

            type: 'equipment',

            read: false,

            createdAt: new Date().toISOString()
          }
        ],
        { session }
      );

      updatedRequest = updated.toObject();
    });

    // Respond only after successful commit.
    return res.json(updatedRequest);

  } catch (error) {

    return sendError(res, error);

  } finally {

    if (session) {
      await session.endSession();
    }
  }
});

module.exports = router;