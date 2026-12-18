
const { Schema, model } = require("mongoose");

const ACTIVE_STATUSES = [
  "pending",
  "approved",
  "confirmed"
];

const BOOKING_STATUSES = [
  ...ACTIVE_STATUSES,
  "rejected",
  "cancelled"
];

const bookingSchema = new Schema({
  id: {
    type: String,
    required: true,
    unique: true,
    immutable: true
  },

  venueId: {
    type: String,
    required: true,
    trim: true
  },

  venueName: {
    type: String,
    default: ""
  },

  facultyId: {
    type: String,
    required: true,
    trim: true
  },

  facultyName: {
    type: String,
    default: ""
  },

  date: {
    type: String,
    required: true,
    match: [
      /^\d{4}-\d{2}-\d{2}$/,
      "Date must use YYYY-MM-DD format"
    ]
  },

  timeSlotId: {
    type: String,
    required: true,
    trim: true
  },

  timeSlotLabel: {
    type: String,
    default: ""
  },

  purpose: {
    type: String,
    required: true,
    trim: true,
    maxlength: 500
  },

  notes: {
    type: String,
    default: "",
    maxlength: 2000
  },

  equipmentNeeded: {
    type: [String],
    default: [],
    validate: {
      validator: (items) =>
        items.every(
          (item) =>
            typeof item === "string" &&
            item.trim().length > 0
        ),
      message: "Equipment must contain valid names"
    }
  },

  status: {
    type: String,
    enum: BOOKING_STATUSES,
    default: "confirmed"
  },

  // Internal revision for transactional concurrency protection.
  revision: {
    type: Number,
    default: 0,
    min: 0,
    select: false
  },

  // Preserve compatibility with existing records.
  createdAt: {
    type: String,
    default: () => new Date().toISOString()
  }
});

// Prevent two active bookings for the same venue,
// date and time slot.
bookingSchema.index(
  {
    venueId: 1,
    date: 1,
    timeSlotId: 1
  },
  {
    unique: true,
    partialFilterExpression: {
      status: {
        $in: ACTIVE_STATUSES
      }
    }
  }
);

// Speed up faculty booking history queries.
bookingSchema.index({
  facultyId: 1,
  date: -1
});

// Speed up venue booking queries.
bookingSchema.index({
  venueId: 1,
  date: 1
});

module.exports = model("Booking", bookingSchema);
