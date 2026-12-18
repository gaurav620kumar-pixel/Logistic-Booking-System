
const { Schema, model } = require("mongoose");

const notificationSchema = new Schema(
  {
    id: {
      type: String,
      required: true,
      unique: true,
      immutable: true,
      trim: true
    },

    userId: {
      type: String,
      required: true,
      trim: true,
      index: true
    },

    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200
    },

    message: {
      type: String,
      required: true,
      trim: true,
      maxlength: 3000
    },

    type: {
      type: String,
      default: "system",
      trim: true,
      enum: [
        "system",
        "booking",
        "request",
        "cancellation",
        "equipment",
        "maintenance"
      ]
    },

    read: {
      type: Boolean,
      default: false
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

// Efficiently fetch a user's latest notifications.
notificationSchema.index({
  userId: 1,
  createdAt: -1
});

module.exports = model(
  "Notification",
  notificationSchema
);
