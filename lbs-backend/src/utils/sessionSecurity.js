"use strict";

const {
  createHmac,
  timingSafeEqual
} = require("node:crypto");

const SESSION_DURATION_SECONDS = 8 * 60 * 60;

const SESSION_ISSUER = "lbs-backend";
const SESSION_AUDIENCE = "lbs-frontend";

const createCredentialFingerprint = (
  userId,
  passwordHash
) => {

  const secret = process.env.JWT_SECRET;

  if (
    typeof secret !== "string" ||
    secret.length < 32
  ) {
    throw new Error(
      "Invalid session security configuration"
    );
  }

  if (
    typeof userId !== "string" ||
    !userId ||
    typeof passwordHash !== "string" ||
    !passwordHash
  ) {
    throw new Error(
      "Invalid session credential data"
    );
  }

  return createHmac("sha256", secret)
    .update(
      JSON.stringify([
        "lbs-session-credential-v1",
        userId,
        passwordHash
      ])
    )
    .digest("hex");
};

const fingerprintsMatch = (
  expected,
  actual
) => {

  if (
    typeof expected !== "string" ||
    typeof actual !== "string" ||
    !/^[a-f0-9]{64}$/.test(expected) ||
    !/^[a-f0-9]{64}$/.test(actual)
  ) {
    return false;
  }

  return timingSafeEqual(
    Buffer.from(expected, "hex"),
    Buffer.from(actual, "hex")
  );
};

module.exports = {
  SESSION_DURATION_SECONDS,
  SESSION_ISSUER,
  SESSION_AUDIENCE,
  createCredentialFingerprint,
  fingerprintsMatch
};