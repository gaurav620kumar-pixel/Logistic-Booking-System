
const router = require("express").Router();
const mongoose = require("mongoose");
const { randomUUID } = require("node:crypto");

const CompromiseRequest = require("../models/CompromiseRequest");
const Booking = require("../models/Booking");
const EquipmentRequest = require("../models/EquipmentRequest");
const Notification = require("../models/Notification");
const User = require("../models/User");
const auth = require("../middleware/auth");

// All transfer request routes require authentication.

router.use(auth);

const newId = (prefix) => `${prefix}${randomUUID()}`;


const MAX_REASON_LENGTH = 1000;

function getTodayIST() {

  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(new Date());

  const values = Object.fromEntries(
    parts.map(({ type, value }) => [type, value])
  );

  return `${values.year}-${values.month}-${values.day}`;
}

function isValidBookingDate(value) {

  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value)
  ) {
    return false;
  }

  const parsed = new Date(
    `${value}T00:00:00.000Z`
  );

  return (
    !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value
  );
}


function fail(status, message) {

  const error = new Error(message);

  error.status = status;

  throw error;
}

function sendError(res, error) {

  if (error.status) {

    return res.status(error.status).json({
      error: error.message
    });
  }

  if (error.code === 11000) {

    return res.status(409).json({
      error: "Duplicate request or booking conflict"
    });
  }

  if (error.name === "ValidationError") {

    return res.status(400).json({
      error: "Invalid transfer request data"
    });
  }

  console.error("Compromise request error:", error);

  return res.status(500).json({
    error: "Unable to process slot transfer"
  });
}

function facultyOrAdmin(req, res, next) {

  if (
    req.user.role !== "faculty" &&
    req.user.role !== "admin"
  ) {

    return res.status(403).json({
      error: "Faculty or administrator access required"
    });
  }

  next();
}

function adminOnly(req, res, next) {

  if (req.user.role !== "admin") {

    return res.status(403).json({
      error: "Administrator access required"
    });
  }

  next();
}

router.get("/", facultyOrAdmin, async (req, res) => {

  try {

    const query =
      req.user.role === "admin"
        ? {}
        : {
            $or: [
              { fromFacultyId: req.user.id },
              { toFacultyId: req.user.id }
            ]
          };

    const requests = await CompromiseRequest.find(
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

router.post("/", async (req, res) => {

  let session;

  try {

    // Only faculty members can request transfers.
    if (req.user.role !== "faculty") {
      fail(
        403,
        "Only faculty members can request slot transfers"
      );
    }

    const { bookingId, reason } = req.body || {};

    // Validate booking ID.
    if (
      typeof bookingId !== "string" ||
      !bookingId.trim() ||
      bookingId.length > 150
    ) {
      fail(400, "Valid booking ID is required");
    }

    // Validate transfer reason.
    if (
      typeof reason !== "string" ||
      !reason.trim() ||
      reason.trim().length > MAX_REASON_LENGTH
    ) {
      fail(
        400,
        "Reason is required and cannot exceed 1000 characters"
      );
    }

    const normalizedBookingId = bookingId.trim();
    const normalizedReason = reason.trim();

    session = await mongoose.startSession();

    let createdRequest;

    await session.withTransaction(async () => {

      // Validate and write to the shared booking document.
      const booking = await Booking.findOneAndUpdate(
        {
          id: normalizedBookingId,
          status: "confirmed"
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

      if (!booking) {
        fail(404, "Confirmed booking not found");
      }

      // Validate booking date.
      if (!isValidBookingDate(booking.date)) {
        fail(
          409,
          "Original booking has an invalid date"
        );
      }

      if (booking.date < getTodayIST()) {
        fail(
          400,
          "Cannot request a transfer for a past booking"
        );
      }

      // Prevent requesting your own booking.
      if (booking.facultyId === req.user.id) {
        fail(
          400,
          "You cannot request your own booking"
        );
      }

      // Verify requesting faculty.
      const requester = await User.findOne({
        id: req.user.id,
        role: "faculty"
      }).session(session);

      if (!requester) {
        fail(403, "Faculty account not found");
      }

      // Verify current booking owner.
      const owner = await User.findOne({
        id: booking.facultyId,
        role: "faculty"
      }).session(session);

      if (!owner) {
        fail(
          409,
          "Current booking owner is not an active faculty member"
        );
      }

      // Prevent duplicate pending requests.
      const existing = await CompromiseRequest.exists({
        bookingId: booking.id,
        fromFacultyId: requester.id,
        status: "pending"
      }).session(session);

      if (existing) {
        fail(
          409,
          "You already have a pending request for this booking"
        );
      }

      const createdAt = new Date().toISOString();

      // Create transfer request inside the transaction.
      const [cReq] = await CompromiseRequest.create(
        [
          {
            id: newId("cr"),

            fromFacultyId: requester.id,
            fromFacultyName: requester.name,

            toFacultyId: owner.id,
            toFacultyName: owner.name,

            bookingId: booking.id,

            venueId: booking.venueId,
            venueName: booking.venueName,

            date: booking.date,
            timeSlot: booking.timeSlotLabel,
            timeSlotId: booking.timeSlotId,

            reason: normalizedReason,
            status: "pending",
            createdAt
          }
        ],
        { session }
      );

      // Find administrator accounts.
      const admins = await User.find(
        { role: "admin" },
        { id: 1, _id: 0 }
      ).session(session).lean();

      const notifications = [
        {
          id: newId("n"),

          userId: owner.id,

          title: "Slot Transfer Request",

          message:
            `${requester.name} has requested your slot at ` +
            `${booking.venueName} on ${booking.date} ` +
            `(${booking.timeSlotLabel}). ` +
            `Reason: ${normalizedReason}. ` +
            `The request is awaiting administrator approval.`,

          type: "request",
          read: false,
          createdAt
        }
      ];

      // Notify all administrators.
      for (const admin of admins) {

        notifications.push({
          id: newId("n"),

          userId: admin.id,

          title: "New Transfer Request",

          message:
            `${requester.name} has requested a transfer ` +
            `from ${owner.name} for ${booking.venueName} ` +
            `on ${booking.date} ` +
            `(${booking.timeSlotLabel}). ` +
            `Reason: ${normalizedReason}. ` +
            `Administrator approval is required.`,

          type: "request",
          read: false,
          createdAt
        });
      }

      // Save notifications atomically with the request.
      await Notification.insertMany(
        notifications,
        { session }
      );

      createdRequest = cReq.toObject();
    });

    // Respond only after transaction commit.
    return res.status(201).json(createdRequest);

  } catch (error) {

    return sendError(res, error);

  } finally {

    if (session) {
      await session.endSession();
    }
  }
});

router.put("/:id", adminOnly, async (req, res) => {

  const { status } = req.body || {};

  // Validate requested decision.

  if (!["accepted", "declined"].includes(status)) {

    return res.status(400).json({
      error: "Status must be accepted or declined"
    });
  }

  // Validate transfer request ID.

  if (
    typeof req.params.id !== "string" ||
    !req.params.id.trim() ||
    req.params.id.length > 150
  ) {

    return res.status(400).json({
      error: "Invalid request ID"
    });
  }

  let session;

  try {

    session = await mongoose.startSession();

    let updatedRequest;

    // Begin MongoDB transaction.

    await session.withTransaction(async () => {

      // Find the transfer request.

      const cReq = await CompromiseRequest.findOne({
        id: req.params.id
      }).session(session);

      if (!cReq) {

        fail(
          404,
          "Request not found"
        );
      }

      // Additional administrator permission check.

      if (req.user.role !== "admin") {

        fail(
          403,
          "Administrator access required"
        );
      }

      // Prevent processing the same request twice.

      if (cReq.status !== "pending") {

        fail(
          409,
          "Request has already been processed"
        );
      }

      if (status === "accepted") {

        // Verify the requester is still a faculty member.

        const requester = await User.findOne({
          id: cReq.fromFacultyId,
          role: "faculty"
        }).session(session);

        if (!requester) {

          fail(
            409,
            "Requesting faculty account is no longer available"
          );
        }

        // Verify the original booking still exists,
        // is confirmed and belongs to the original owner.

        const original = await Booking.findOne({
          id: cReq.bookingId,

          facultyId: cReq.toFacultyId,

          venueId: cReq.venueId,

          date: cReq.date,

          timeSlotId: cReq.timeSlotId,

          status: "confirmed"
        }).session(session);

        if (!original) {

          fail(
            409,
            "Original booking is no longer available for transfer"
          );
        }


// Verify booking date before transferring ownership.

        if (!isValidBookingDate(original.date)) {

          fail(
            409,
            "Original booking has an invalid date"
          );
        }

        // Expired bookings cannot be transferred.

        if (original.date < getTodayIST()) {

          fail(
            409,
            "Cannot approve a transfer for a past booking"
          );
        }

        // Find equipment linked to this exact booking.

        const linkedEquipment = await EquipmentRequest.find({
          bookingId: original.id
        }).session(session);

        const normalizeSlot = value =>
          String(value || "")
            .replace(/[\u2013\u2014]/g, "-")
            .replace(/\s+/g, " ")
            .trim()
            .toLowerCase();

        const transferTime = new Date().toISOString();

        const affectedStaffIds = new Set();

        for (const equipment of linkedEquipment) {

          // Reject inconsistent equipment records.

          if (
            equipment.facultyId !== original.facultyId ||
            equipment.venueId !== original.venueId ||
            equipment.date !== original.date ||
            normalizeSlot(equipment.timeSlot) !==
              normalizeSlot(original.timeSlotLabel) ||
            !["pending", "acknowledged", "ready"]
              .includes(equipment.status)
          ) {
            fail(
              409,
              "Linked equipment request is inconsistent with the booking"
            );
          }

          // Preserve original requester on first transfer.

          if (!equipment.originalFacultyId) {

            equipment.originalFacultyId =
              equipment.facultyId;

            equipment.originalFacultyName =
              equipment.facultyName;
          }

          // Update current equipment ownership.

          equipment.facultyId = requester.id;
          equipment.facultyName = requester.name;
          equipment.lastTransferredAt = transferTime;

          await equipment.save({ session });

          if (equipment.staffId) {
            affectedStaffIds.add(equipment.staffId);
          }
        }

        // Transfer booking ownership.

        original.facultyId = requester.id;

        original.facultyName = requester.name;

        await original.save({ session });

        // Mark the transfer request as accepted.

        cReq.status = "accepted";

        await cReq.save({ session });

        // Find competing pending transfer requests
        // for the same booking.

        const otherRequests =
          await CompromiseRequest.find({
            bookingId: cReq.bookingId,

            id: { $ne: cReq.id },

            status: "pending"
          }).session(session);

        // Automatically decline competing requests.

        for (const other of otherRequests) {

          other.status = "declined";

          await other.save({ session });
        }

        const createdAt = new Date().toISOString();

        const notifications = [

          // Notify the new booking owner.

          {
            id: newId("n"),

            userId: requester.id,

            title: "Slot Transfer Approved",

            message:
              `An administrator approved your transfer request. ` +
              `${original.venueName} on ${original.date} ` +
              `(${original.timeSlotLabel}) is now booked for you.`,

            type: "booking",

            read: false,

            createdAt
          },

          // Notify the original booking owner.

          {
            id: newId("n"),

            userId: cReq.toFacultyId,

            title: "Slot Transferred",

            message:
              `An administrator transferred your booking at ` +
              `${original.venueName} on ${original.date} ` +
              `(${original.timeSlotLabel}) to ${requester.name}.`,

            type: "cancellation",

            read: false,

            createdAt
          }
        ];

        // Notify the new owner about transferred equipment.

        if (linkedEquipment.length > 0) {

          notifications.push({

            id: newId("n"),

            userId: requester.id,

            title: "Equipment Ownership Transferred",

            message:
              linkedEquipment.length +
              " equipment request(s) for " +
              original.venueName +
              " on " +
              original.date +
              " (" +
              original.timeSlotLabel +
              ") are now associated with your booking. " +
              "Existing equipment statuses remain unchanged.",

            type: "equipment",

            read: false,

            createdAt
          });

          // Notify each assigned staff member once.

          for (const staffId of affectedStaffIds) {

            notifications.push({

              id: newId("n"),

              userId: staffId,

              title: "Equipment Booking Owner Changed",

              message:
                "The booking at " +
                original.venueName +
                " on " +
                original.date +
                " (" +
                original.timeSlotLabel +
                ") has been transferred to " +
                requester.name +
                ". Existing equipment arrangements remain unchanged.",

              type: "equipment",

              read: false,

              createdAt
            });
          }
        }

        // Notify faculty members whose competing
        // transfer requests were automatically declined.

        for (const other of otherRequests) {

          notifications.push({

            id: newId("n"),

            userId: other.fromFacultyId,

            title: "Slot Request Declined",

            message:
              `The slot at ${original.venueName} on ` +
              `${original.date} (${original.timeSlotLabel}) ` +
              `is no longer available.`,

            type: "cancellation",

            read: false,

            createdAt
          });
        }

        // Save notifications within the same transaction.

        await Notification.insertMany(
          notifications,
          { session }
        );

      } else {

        cReq.status = "declined";

        await cReq.save({ session });

        const createdAt = new Date().toISOString();

        // Notify both faculty members.

        await Notification.create(
          [

            // Notify requesting faculty member.

            {
              id: newId("n"),

              userId: cReq.fromFacultyId,

              title: "Slot Request Declined",

              message:
                `An administrator declined your transfer request ` +
                `for ${cReq.venueName} on ${cReq.date} ` +
                `(${cReq.timeSlot}).`,

              type: "request",

              read: false,

              createdAt
            },

            // Notify original booking owner.

            {
              id: newId("n"),

              userId: cReq.toFacultyId,

              title: "Transfer Request Declined",

              message:
                `An administrator declined the transfer request ` +
                `submitted by ${cReq.fromFacultyName} ` +
                `for ${cReq.venueName} on ${cReq.date} ` +
                `(${cReq.timeSlot}). ` +
                `This decision did not change your booking.`,

              type: "request",

              read: false,

              createdAt
            }
          ],
          { session }
        );
      }

      // Prepare the updated transfer request response.

      updatedRequest = cReq.toObject();

    });

    // Transaction completed successfully.

    return res.json(updatedRequest);

  } catch (error) {

    return sendError(res, error);

  } finally {

    // Always release the MongoDB session.

    if (session) {

      await session.endSession();
    }
  }
});

module.exports = router;
