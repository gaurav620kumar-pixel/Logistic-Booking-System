"use strict";

const jwt = require("jsonwebtoken");

const User = require("../models/User");
const Session = require("../models/Session");

const {
  SESSION_DURATION_SECONDS,
  SESSION_ISSUER,
  SESSION_AUDIENCE,
  createCredentialFingerprint,
  fingerprintsMatch
} = require("../utils/sessionSecurity");

const ALLOWED_ROLES = [
  "admin",
  "faculty",
  "staff"
];

const unauthorized = (res) =>
  res.status(401).json({
    error: "Invalid, expired or revoked authentication session"
  });

module.exports = async (req, res, next) => {

  const secret = process.env.JWT_SECRET;

  if (
    typeof secret !== "string" ||
    secret.length < 32
  ) {
    return res.status(500).json({
      error: "Server authentication configuration error"
    });
  }

  const header = req.headers.authorization;

  if (
    typeof header !== "string" ||
    !/^Bearer\s+\S+$/i.test(header)
  ) {
    return unauthorized(res);
  }

  const token = header.replace(/^Bearer\s+/i, "");

  let decoded;

  try {

    decoded = jwt.verify(token, secret, {
      algorithms: ["HS256"],
      issuer: SESSION_ISSUER,
      audience: SESSION_AUDIENCE,
      maxAge: SESSION_DURATION_SECONDS
    });

  } catch {

    return unauthorized(res);
  }

  const now = Math.floor(Date.now() / 1000);

  if (
    !decoded ||
    typeof decoded !== "object" ||
    typeof decoded.id !== "string" ||
    !decoded.id.trim() ||
    typeof decoded.jti !== "string" ||
    !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(decoded.jti) ||
    !Number.isSafeInteger(decoded.iat) ||
    !Number.isSafeInteger(decoded.exp) ||
    decoded.iat > now ||
    decoded.exp <= now ||
    decoded.exp <= decoded.iat ||
    decoded.exp - decoded.iat > SESSION_DURATION_SECONDS
  ) {
    return unauthorized(res);
  }

  try {

    const session = await Session.findOne({
      id: decoded.jti,
      userId: decoded.id,
      revokedAt: null,
      expiresAt: { $gt: new Date() }
    })
      .select("+credentialFingerprint")
      .lean();

    if (
      !session ||
      session.expiresAt.getTime() !== decoded.exp * 1000
    ) {
      return unauthorized(res);
    }

    const user = await User.findOne({
      id: decoded.id
    })
      .select("id role +password")
      .lean();

    if (
      !user ||
      !user.password ||
      !user._id ||
      !session.accountId ||
      String(user._id) !== String(session.accountId)
    ) {
      return unauthorized(res);
    }

    const currentFingerprint =
      createCredentialFingerprint(
        user.id,
        user.password
      );

    if (
      !fingerprintsMatch(
        session.credentialFingerprint,
        currentFingerprint
      )
    ) {
      return unauthorized(res);
    }

    if (!ALLOWED_ROLES.includes(user.role)) {
      return res.status(403).json({
        error: "User account has an invalid role"
      });
    }

    req.user = {
      id: user.id,
      role: user.role
    };

    req.authSession = {
      id: session.id
    };

    return next();

  } catch {

    console.error("Authentication database error");

    return res.status(503).json({
      error: "Authentication service temporarily unavailable"
    });
  }
};