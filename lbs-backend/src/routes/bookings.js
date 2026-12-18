
const router = require("express").Router();
const mongoose = require("mongoose");
const { randomUUID } = require("node:crypto");

const Booking = require("../models/Booking");
const EquipmentRequest = require("../models/EquipmentRequest");
const Notification = require("../models/Notification");
const CompromiseRequest = require("../models/CompromiseRequest");
const Venue = require("../models/Venue");
const User = require("../models/User");
const TimeSlot = require("../models/TimeSlot");
const auth = require("../middleware/auth");

router.use(auth);

const ACTIVE_STATUSES = [
  "pending",
  "approved",
  "confirmed"
];

const newId = (prefix) => `${prefix}-${randomUUID()}`;

const validDate = (value) => {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value)
  ) {
    return false;
  }

  const [year, month, day] = value
    .split("-")
    .map(Number);

  const date = new Date(
    Date.UTC(year, month - 1, day)
  );

  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
};

const getCampusClock = (now = new Date()) => {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23"
  }).formatToParts(now);

  const values = Object.fromEntries(
    parts
      .filter(part => part.type !== "literal")
      .map(part => [part.type, part.value])
  );

  return {
    date: `${values.year}-${values.month}-${values.day}`,
    time: `${values.hour}:${values.minute}`
  };
};

const validSlotTime = value =>
  typeof value === "string" &&
  /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);

const validText = (value, maxLength) =>
  typeof value === "string" &&
  value.trim().length > 0 &&
  value.trim().length <= maxLength;

const adminOnly = (req, res, next) => {
  if (req.user?.role !== "admin") {
    return res.status(403).json({
      error: "Admin access required"
    });
  }

  next();
};

const handleError = (res, error, message) => {
  if (error.code === 11000) {
    return res.status(409).json({
      error: "This venue slot is already booked"
    });
  }

  if (error.name === "ValidationError") {
    return res.status(400).json({
      error: "Invalid booking data"
    });
  }

  console.error(message, error);

  return res.status(500).json({
    error: message
  });
};

router.get("/", async (req, res) => {
  try {
    const { id, role } = req.user;

    if (role === "admin") {
      const bookings = await Booking.find({})
        .select("-__v")
        .lean();

      return res.json(bookings);
    }

    if (role === "faculty") {
      const bookings = await Booking.find({
        $or: [
          { facultyId: id },
          { status: { $in: ACTIVE_STATUSES } }
        ]
      }).lean();

      const safeBookings = bookings.map((booking) => {
        if (booking.facultyId === id) {
          const { __v, ...ownBooking } = booking;
          return ownBooking;
        }

        return {
          id: booking.id,
          venueId: booking.venueId,
          venueName: booking.venueName,
          facultyId: booking.facultyId,
          facultyName: booking.facultyName,
          date: booking.date,
          timeSlotId: booking.timeSlotId,
          timeSlotLabel: booking.timeSlotLabel,
          status: booking.status
        };
      });

      return res.json(safeBookings);
    }

    if (role === "staff") {
      const bookings = await Booking.find(
        {
          status: { $in: ACTIVE_STATUSES }
        },
        {
          _id: 0,
          id: 1,
          venueId: 1,
          venueName: 1,
          date: 1,
          timeSlotId: 1,
          timeSlotLabel: 1,
          status: 1
        }
      ).lean();

      return res.json(bookings);
    }

    return res.status(403).json({
      error: "Access denied"
    });

  } catch (error) {
    return handleError(
      res,
      error,
      "Failed to fetch bookings"
    );
  }
});

router.get("/check-conflict", async (req, res) => {
  try {
    const { venueId, date, timeSlotId } = req.query;

    if (
      !validText(venueId, 150) ||
      !validDate(date) ||
      !validText(timeSlotId, 150)
    ) {
      return res.status(400).json({
        error:
          "Valid venueId, date and timeSlotId are required"
      });
    }

    const conflict = await Booking.exists({
      venueId: venueId.trim(),
      date,
      timeSlotId: timeSlotId.trim(),
      status: { $in: ACTIVE_STATUSES }
    });

    return res.json({
      hasConflict: Boolean(conflict)
    });

  } catch (error) {
    return handleError(
      res,
      error,
      "Failed to check booking conflict"
    );
  }
});

router.post("/", async (req, res) => {
  try {
    if (
      req.user.role !== "faculty" &&
      req.user.role !== "admin"
    ) {
      return res.status(403).json({
        error:
          "Only faculty or administrators can create bookings"
      });
    }

    const {
      venueId,
      date,
      timeSlotId,
      purpose,
      notes,
      equipmentNeeded
    } = req.body || {};

    if (
      !validText(venueId, 150) ||
      !validDate(date) ||
      !validText(timeSlotId, 150) ||
      !validText(purpose, 500)
    ) {
      return res.status(400).json({
        error:
          "Valid venue, date, time slot and purpose are required. Purpose must be 500 characters or fewer."
      });
    }

    if (
      notes !== undefined &&
      (
        typeof notes !== "string" ||
        notes.length > 2000
      )
    ) {
      return res.status(400).json({
        error:
          "Notes must be a string of 2000 characters or fewer"
      });
    }

    if (
      equipmentNeeded !== undefined &&
      (
        !Array.isArray(equipmentNeeded) ||
        equipmentNeeded.length > 50 ||
        equipmentNeeded.some(
          (item) =>
            typeof item !== "string" ||
            !item.trim() ||
            item.length > 100
        )
      )
    ) {
      return res.status(400).json({
        error: "Invalid equipment list"
      });
    }

    if (date < getCampusClock().date) {
      return res.status(400).json({
        error: "Bookings cannot be created for past dates"
      });
    }

    const normalizedVenueId = venueId.trim();
    const normalizedTimeSlotId = timeSlotId.trim();

    const venue = await Venue.findOne({
      id: normalizedVenueId
    });

    if (!venue) {
      return res.status(404).json({
        error: "Venue not found"
      });
    }

    if (venue.status === "maintenance") {
      return res.status(409).json({
        error: "Venue is currently under maintenance"
      });
    }

    const slot = await TimeSlot.findOne({
      id: normalizedTimeSlotId
    });

    if (!slot) {
      return res.status(400).json({
        error: "Invalid time slot"
      });
    }

    if (
      !validSlotTime(slot.startTime) ||
      !validSlotTime(slot.endTime) ||
      slot.startTime >= slot.endTime
    ) {
      console.error("Invalid booking time-slot configuration");

      return res.status(503).json({
        error: "Time slot is temporarily unavailable"
      });
    }

    const faculty = await User.findOne({
      id: req.user.id
    });

    if (!faculty) {
      return res.status(401).json({
        error: "Authenticated user not found"
      });
    }

    const conflict = await Booking.exists({
      venueId: normalizedVenueId,
      date,
      timeSlotId: normalizedTimeSlotId,
      status: { $in: ACTIVE_STATUSES }
    });

    if (conflict) {
      return res.status(409).json({
        error: "This venue slot is already booked"
      });
    }

    const campusClock = getCampusClock();

    if (
      date < campusClock.date ||
      (
        date === campusClock.date &&
        slot.startTime <= campusClock.time
      )
    ) {
      return res.status(400).json({
        error: "The selected booking time slot has already started"
      });
    }

    const booking = await Booking.create({
      id: newId("b"),
      venueId: venue.id,
      venueName: venue.name,
      facultyId: faculty.id,
      facultyName: faculty.name,
      date,
      timeSlotId: slot.id,
      timeSlotLabel: slot.label || "",
      purpose: purpose.trim(),
      notes: notes?.trim() || "",
      equipmentNeeded:
        equipmentNeeded?.map((item) => item.trim()) || [],
      status: "confirmed",
      createdAt: new Date().toISOString()
    });

    // Notify assigned venue staff.
    if (venue.assignedStaff) {
      try {
        await Notification.create({
          id: newId("n"),
          userId: venue.assignedStaff,
          title: "New Venue Booking",
          message:
            `${faculty.name} has booked ` +
            `${venue.name} on ${date} ` +
            `at ${slot.label || ""}.`,
          type: "booking",
          read: false,
          createdAt: new Date().toISOString()
        });

      } catch (notificationError) {
        console.error(
          "Booking saved, notification failed:",
          notificationError
        );
      }
    }

    return res.status(201).json(booking);

  } catch (error) {
    return handleError(
      res,
      error,
      "Failed to create booking"
    );
  }
});

router.put("/:id/cancel", async (req, res) => {
  let session;

  try {
    session = await mongoose.startSession();

    let updatedBooking = null;

    await session.withTransaction(async () => {
      const booking = await Booking.findOne({
        id: req.params.id
      }).session(session);

      if (!booking) {
        const error = new Error("Booking not found");
        error.status = 404;
        throw error;
      }

      // Only the current owner or admin can cancel.
      if (
        booking.facultyId !== req.user.id &&
        req.user.role !== "admin"
      ) {
        const error = new Error(
          "Not authorized to cancel this booking"
        );
        error.status = 403;
        throw error;
      }

      if (!ACTIVE_STATUSES.includes(booking.status)) {
        const error = new Error(
          "Only active bookings can be cancelled"
        );
        error.status = 409;
        throw error;
      }

      // Conditional update prevents stale owners
      // from cancelling transferred bookings.
      updatedBooking = await Booking.findOneAndUpdate(
        {
          id: booking.id,
          status: { $in: ACTIVE_STATUSES },
          facultyId: booking.facultyId
        },
        {
          $set: {
            status: "cancelled"
          },
          $inc: {
            revision: 1
          }
        },
        {
          returnDocument: "after",
          runValidators: true,
          session
        }
      );

      if (!updatedBooking) {
        const error = new Error(
          "Booking was already modified or cancelled"
        );
        error.status = 409;
        throw error;
      }

      // Cancel equipment linked to this exact booking.
      const linkedEquipment = await EquipmentRequest.find({
        bookingId: booking.id,
        status: {
          $in: ["pending", "acknowledged", "ready"]
        }
      }).session(session);

      const normalizeSlot = value =>
        String(value || "")
          .replace(/[\u2013\u2014]/g, "-")
          .replace(/\s+/g, " ")
          .trim()
          .toLowerCase();

      const affectedStaffIds = new Set();

      // Validate linked records before modifying them.
      for (const equipment of linkedEquipment) {

        if (
          equipment.facultyId !== booking.facultyId ||
          equipment.venueId !== booking.venueId ||
          equipment.date !== booking.date ||
          normalizeSlot(equipment.timeSlot) !==
            normalizeSlot(booking.timeSlotLabel)
        ) {
          const error = new Error(
            "Linked equipment request is inconsistent with the booking"
          );

          error.status = 409;
          throw error;
        }

        if (equipment.staffId) {
          affectedStaffIds.add(equipment.staffId);
        }
      }

      if (linkedEquipment.length > 0) {

        const result = await EquipmentRequest.updateMany(
          {
            bookingId: booking.id,
            _id: {
              $in: linkedEquipment.map(item => item._id)
            },
            status: {
              $in: ["pending", "acknowledged", "ready"]
            }
          },
          {
            $set: {
              status: "cancelled"
            }
          },
          {
            session,
            runValidators: true
          }
        );

        if (result.modifiedCount !== linkedEquipment.length) {
          const error = new Error(
            "Equipment requests changed during cancellation"
          );

          error.status = 409;
          throw error;
        }

        const createdAt = new Date().toISOString();

        const equipmentNotifications = [
          {
            id: newId("n"),
            userId: booking.facultyId,
            title: "Equipment Requests Cancelled",
            message:
              `${linkedEquipment.length} equipment request(s) ` +
              `for ${booking.venueName} on ${booking.date} ` +
              `(${booking.timeSlotLabel}) were cancelled ` +
              `because the booking was cancelled.`,
            type: "equipment",
            read: false,
            createdAt
          }
        ];

        // Notify each affected staff member once.
        for (const staffId of affectedStaffIds) {

          equipmentNotifications.push({
            id: newId("n"),
            userId: staffId,
            title: "Equipment Setup Cancelled",
            message:
              `The booking at ${booking.venueName} ` +
              `on ${booking.date} ` +
              `(${booking.timeSlotLabel}) was cancelled. ` +
              `Equipment arrangements are no longer required.`,
            type: "equipment",
            read: false,
            createdAt
          });
        }

        // Notifications must commit with the cancellation.
        await Notification.insertMany(
          equipmentNotifications,
          { session }
        );
      }

      // Find transfer requests that are still pending.
      const pendingRequests =
        await CompromiseRequest.find({
          bookingId: booking.id,
          status: "pending"
        }).session(session);

      if (pendingRequests.length > 0) {
        // Close pending requests.
        await CompromiseRequest.updateMany(
          {
            bookingId: booking.id,
            status: "pending"
          },
          {
            $set: {
              status: "declined"
            }
          },
          {
            session
          }
        );

        // Notify each requester that their
        // pending transfer request was closed.
        const notifications = pendingRequests.map(
          (request) => ({
            id: newId("n"),
            userId: request.fromFacultyId,
            title: "Transfer Request Closed",
            message:
              `Your transfer request for ` +
              `${booking.venueName} on ${booking.date} ` +
              `(${booking.timeSlotLabel}) was closed ` +
              `because the booking was cancelled.`,
            type: "cancellation",
            read: false,
            createdAt: new Date().toISOString()
          })
        );

        await Notification.insertMany(
          notifications,
          { session }
        );
      }
    });

    return res.json(updatedBooking);

  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({
        error: error.message
      });
    }

    return handleError(
      res,
      error,
      "Failed to cancel booking"
    );

  } finally {
    if (session) {
      await session.endSession();
    }
  }
});

router.put(
  "/:id/approve",
  adminOnly,
  async (req, res) => {
    try {
      const booking =
        await Booking.findOneAndUpdate(
          {
            id: req.params.id,
            status: "pending"
          },
          {
            $set: {
              status: "confirmed"
            }
          },
          {
            returnDocument: "after",
            runValidators: true
          }
        );

      if (!booking) {
        return res.status(409).json({
          error:
            "Pending booking not found or already processed"
        });
      }

      return res.json(booking);

    } catch (error) {
      return handleError(
        res,
        error,
        "Failed to approve booking"
      );
    }
  }
);

router.put(
  "/:id/reject",
  adminOnly,
  async (req, res) => {
    try {
      const reason =
        typeof req.body?.reason === "string"
          ? req.body.reason.trim()
          : "";

      if (reason.length > 2000) {
        return res.status(400).json({
          error:
            "Rejection reason cannot exceed 2000 characters"
        });
      }

      const booking =
        await Booking.findOneAndUpdate(
          {
            id: req.params.id,
            status: "pending"
          },
          {
            $set: {
              status: "rejected",
              notes: reason
            }
          },
          {
            returnDocument: "after",
            runValidators: true
          }
        );

      if (!booking) {
        return res.status(409).json({
          error:
            "Pending booking not found or already processed"
        });
      }

      return res.json(booking);

    } catch (error) {
      return handleError(
        res,
        error,
        "Failed to reject booking"
      );
    }
  }
);

module.exports = router;
