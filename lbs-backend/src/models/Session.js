"use strict";

const mongoose = require("mongoose");

const { Schema, model } = mongoose;

const sessionSchema = new Schema(
  {
    id: {
      type: String,
      required: true,
      immutable: true
    },

    userId: {
      type: String,
      required: true,
      immutable: true
    },

    accountId: {
      type: Schema.Types.ObjectId,
      required: true,
      immutable: true
    },

    credentialFingerprint: {
      type: String,
      required: true,
      immutable: true,
      select: false
    },

    expiresAt: {
      type: Date,
      required: true,
      immutable: true
    },

    revokedAt: {
      type: Date,
      default: null
    }
  },
  {
    collection: "sessions",
    timestamps: true,
    versionKey: false
  }
);

sessionSchema.index(
  { id: 1 },
  {
    unique: true,
    name: "session_id_unique"
  }
);

sessionSchema.index(
  { expiresAt: 1 },
  {
    expireAfterSeconds: 0,
    name: "session_expiration_ttl"
  }
);

sessionSchema.index(
  { userId: 1, revokedAt: 1 },
  {
    name: "user_session_lookup"
  }
);

module.exports = model("Session", sessionSchema);