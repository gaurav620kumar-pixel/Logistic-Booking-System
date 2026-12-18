
const { Schema, model } = require('mongoose');

const equipmentRequestSchema = new Schema(
  {
    id: {
      type: String,
      required: true,
      unique: true,
      immutable: true,
      trim: true,
      maxlength: 150
    },

    bookingId: {
      type: String,
      required: true,
      trim: true,
      maxlength: 150
    },

    // Current equipment owner.
    facultyId: {
      type: String,
      required: true,
      trim: true,
      maxlength: 150
    },

    facultyName: {
      type: String,
      default: '',
      trim: true,
      maxlength: 100
    },

    // Original equipment requester.
    // Optional for backward compatibility.
    originalFacultyId: {
      type: String,
      trim: true,
      maxlength: 150
    },

    originalFacultyName: {
      type: String,
      trim: true,
      maxlength: 100
    },

    // Timestamp of the most recent ownership transfer.
    lastTransferredAt: {
      type: String,
      default: null,
      maxlength: 40
    },

    venueId: {
      type: String,
      required: true,
      trim: true,
      maxlength: 150
    },

    venueName: {
      type: String,
      default: '',
      trim: true,
      maxlength: 150
    },

    staffId: {
      type: String,
      default: '',
      trim: true,
      maxlength: 150
    },

    items: {
      type: [
        {
          type: String,
          trim: true,
          maxlength: 100
        }
      ],
      required: true,
      validate: {
        validator: items =>
          Array.isArray(items) &&
          items.length >= 1 &&
          items.length <= 50,
        message:
          'Equipment requests must contain 1 to 50 items'
      }
    },

    date: {
      type: String,
      default: '',
      maxlength: 10
    },

    timeSlot: {
      type: String,
      default: '',
      trim: true,
      maxlength: 100
    },

    status: {
      type: String,
      enum: ['pending', 'acknowledged', 'ready', 'cancelled'],
      default: 'pending',
      required: true
    },

    notes: {
      type: String,
      default: '',
      maxlength: 2000
    },

    createdAt: {
      type: String,
      default: () => new Date().toISOString(),
      maxlength: 40
    }
  },
  {
    versionKey: false
  }
);

// Prevent duplicate pending equipment requests
// by the same faculty for the same booking.
equipmentRequestSchema.index(
  {
    facultyId: 1,
    bookingId: 1
  },
  {
    unique: true,
    partialFilterExpression: {
      status: 'pending'
    },
    name: 'unique_pending_equipment_request_per_booking'
  }
);

module.exports = model(
  'EquipmentRequest',
  equipmentRequestSchema
);
