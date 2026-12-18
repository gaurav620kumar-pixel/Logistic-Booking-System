
const router = require("express").Router();
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { randomUUID } = require("node:crypto");

const Session = require("../models/Session");

const {
  SESSION_DURATION_SECONDS,
  SESSION_ISSUER,
  SESSION_AUDIENCE,
  createCredentialFingerprint
} = require("../utils/sessionSecurity");

const User = require("../models/User");
const authMiddleware = require("../middleware/auth");

const JWT_SECRET = process.env.JWT_SECRET;

if (!JWT_SECRET || JWT_SECRET.length < 32) {
  throw new Error(
    "JWT_SECRET is missing from environment variables"
  );
}

const JWT_EXPIRES_IN = SESSION_DURATION_SECONDS;

const ALLOWED_ROLES = [
  "admin",
  "faculty",
  "staff"
];

const validEmail = (email) => {
  return (
    typeof email === "string" &&
    email.length <= 254 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  );
};

const sanitizeUser = (user) => {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    department: user.department || "",
    phone: user.phone || ""
  };
};

router.post("/login", async (req, res) => {
  try {
    const { email, password } = req.body || {};

    if (
      typeof email !== "string" ||
      typeof password !== "string" ||
      !email.trim() ||
      !password
    ) {
      return res.status(400).json({
        error: "Email and password are required"
      });
    }

    const normalizedEmail = email
      .trim()
      .toLowerCase();

    if (!validEmail(normalizedEmail)) {
      return res.status(400).json({
        error: "Invalid email address"
      });
    }

    if (Buffer.byteLength(password, "utf8") > 72) {
      return res.status(400).json({
        error: "Invalid login credentials"
      });
    }

    // Explicitly retrieve password hash because
    // User.js sets password select: false.
    const user = await User.findOne({
      email: normalizedEmail
    }).select("+password");

    if (!user || !user.password) {
      return res.status(401).json({
        error: "Invalid email or password"
      });
    }

    const passwordMatches = await bcrypt.compare(
      password,
      user.password
    );

    if (!passwordMatches) {
      return res.status(401).json({
        error: "Invalid email or password"
      });
    }

    if (!ALLOWED_ROLES.includes(user.role)) {
      return res.status(403).json({
        error: "Account role is not authorized"
      });
    }

    // Bind the signed JWT to a server-side session.
    const sessionId = randomUUID();

    const issuedAt = Math.floor(Date.now() / 1000);

    const token = jwt.sign(
      {
        id: user.id,
        role: user.role,
        iat: issuedAt
      },
      JWT_SECRET,
      {
        algorithm: "HS256",
        expiresIn: JWT_EXPIRES_IN,
        issuer: SESSION_ISSUER,
        audience: SESSION_AUDIENCE,
        jwtid: sessionId
      }
    );

    await Session.create({
      id: sessionId,
      userId: user.id,
      accountId: user._id,
      credentialFingerprint:
        createCredentialFingerprint(
          user.id,
          user.password
        ),
      expiresAt: new Date(
        (issuedAt + JWT_EXPIRES_IN) * 1000
      ),
      revokedAt: null
    });

    res.set("Cache-Control", "no-store");

    return res.status(200).json({
      user: sanitizeUser(user),
      token
    });

  } catch (error) {
    console.error(
      "Login error:",
      error.message
    );

    return res.status(500).json({
      error: "Unable to log in at this time"
    });
  }
});

router.get("/me", authMiddleware, async (req, res) => {
  try {
    const user = await User.findOne({
      id: req.user.id
    })
      .select("id name email role department phone")
      .lean();

    if (!user) {
      return res.status(401).json({
        error: "User account no longer exists"
      });
    }

    if (!ALLOWED_ROLES.includes(user.role)) {
      return res.status(403).json({
        error: "Account role is not authorized"
      });
    }

    return res.status(200).json(
      sanitizeUser(user)
    );

  } catch (error) {
    console.error(
      "Fetch current user error:",
      error.message
    );

    return res.status(500).json({
      error: "Unable to fetch account information"
    });
  }
});

router.post("/logout", authMiddleware, async (req, res) => {
  try {

    await Session.updateOne(
      {
        id: req.authSession.id,
        userId: req.user.id,
        revokedAt: null
      },
      {
        $set: {
          revokedAt: new Date()
        }
      }
    );

    res.set("Cache-Control", "no-store");

    return res.status(204).end();

  } catch {

    console.error("Session revocation failed");

    return res.status(503).json({
      error: "Unable to revoke authentication session"
    });
  }
});

module.exports = router;
