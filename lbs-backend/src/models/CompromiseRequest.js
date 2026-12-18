
const { Schema, model } = require("mongoose");

const compromiseRequestSchema = new Schema(
  {
    id: {
      type: String,
      required: true,
      unique: true,
      immutable: true,
      trim: true
    },

    fromFacultyId: {
      type: String,
      required: true,
      trim: true
    },

    fromFacultyName: {
      type: String,
      default: "",
      trim: true
    },

    toFacultyId: {
      type: String,
      required: true,
      trim: true
    },

    toFacultyName: {
      type: String,
      default: "",
      trim: true
    },

    bookingId: {
      type: String,
      required: true,
      trim: true
    },

    venueId: {
      type: String,
      required: true,
      trim: true
    },

    venueName: {
      type: String,
      default: "",
      trim: true
    },

    date: {
      type: String,
      required: true,
      match: /^\d{4}-\d{2}-\d{2}$/
    },

    timeSlot: {
      type: String,
      default: ""
    },

    timeSlotId: {
      type: String,
      required: true,
      trim: true
    },

    reason: {
      type: String,
      required: true,
      trim: true,
      maxlength: 1000
    },

    status: {
      type: String,
      enum: ["pending", "accepted", "declined"],
      default: "pending",
      required: true
    },

    createdAt: {
      type: String,
      default: () => new Date().toISOString()
    }
  },
  {
    versionKey: false
  }
);

// Fast booking request lookup.
compromiseRequestSchema.index({
  bookingId: 1,
  status: 1
});

// Fast lookup of received requests.
compromiseRequestSchema.index({
  toFacultyId: 1,
  status: 1
});

// Fast lookup of sent requests.
compromiseRequestSchema.index({
  fromFacultyId: 1,
  status: 1
});

// Prevent duplicate pending requests
// from the same faculty for the same booking.
compromiseRequestSchema.index(
  {
    bookingId: 1,
    fromFacultyId: 1
  },
  {
    unique: true,
    partialFilterExpression: {
      status: "pending"
    }
  }
);

module.exports = model(
  "CompromiseRequest",
  compromiseRequestSchema
);
