
const mongoose = require("mongoose");

const { Schema, model } = mongoose;

const userSchema = new Schema(
  {
    id: {
      type: String,
      required: true,
      unique: true,
      immutable: true
    },

    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100
    },

    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 254
    },

    password: {
      type: String,
      required: true,
      select: false
    },

    role: {
      type: String,
      enum: ["admin", "faculty", "staff"],
      required: true,
      default: "faculty"
    },

    department: {
      type: String,
      default: "",
      trim: true,
      maxlength: 100
    },

    phone: {
      type: String,
      default: "",
      trim: true,
      maxlength: 30
    }
  },
  {
    timestamps: true,
    versionKey: false
  }
);

module.exports = model("User", userSchema);
