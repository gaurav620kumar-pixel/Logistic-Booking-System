
const { Schema, model } = require("mongoose");

const venueSchema = new Schema({
  id: {
    type: String,
    required: true,
    unique: true,
    immutable: true
  },

  name: {
    type: String,
    required: true,
    trim: true
  },

  type: {
    type: String,
    default: "classroom",
    trim: true
  },

  capacity: {
    type: Number,
    required: true,
    min: 1,
    validate: {
      validator: Number.isInteger,
      message: "Capacity must be a whole number"
    }
  },

  building: {
    type: String,
    required: true,
    trim: true
  },

  floor: {
    type: Number,
    default: 0,
    min: 0,
    validate: {
      validator: Number.isInteger,
      message: "Floor must be a whole number"
    }
  },

  equipment: {
    type: [String],
    default: []
  },

  status: {
    type: String,
    enum: [
      "available",
      "occupied",
      "maintenance"
    ],
    default: "available"
  },

  assignedStaff: {
    type: String,
    default: ""
  }
});

module.exports = model("Venue", venueSchema);
