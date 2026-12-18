
require("dotenv").config();

const dns = require("node:dns");
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const mongoose = require("mongoose");

const connectDB = require("./src/db/mongoose");

const app = express();

const PORT = Number(process.env.PORT || 5000);
const IS_PRODUCTION = process.env.NODE_ENV === "production";

if (!Number.isInteger(PORT) || PORT < 1 || PORT > 65535) {
  throw new Error("Invalid PORT configuration");
}

const HOST = process.env.HOST || "127.0.0.1";

if (!["127.0.0.1", "0.0.0.0"].includes(HOST)) {
  throw new Error("Invalid HOST configuration");
}

// Enable only after verifying the hosting proxy topology.
const proxyHops = process.env.TRUST_PROXY_HOPS || "0";

if (!/^[0-5]$/.test(proxyHops)) {
  throw new Error("Invalid TRUST_PROXY_HOPS configuration");
}

app.set("trust proxy", Number(proxyHops));

const requiredVariables = [
  "JWT_SECRET",
  "MONGO_URI"
];

for (const variable of requiredVariables) {
  if (!process.env[variable]) {
    throw new Error(
      `Missing required environment variable: ${variable}`
    );
  }
}

if (process.env.JWT_SECRET.length < 32) {
  throw new Error(
    "JWT_SECRET must contain at least 32 characters"
  );
}

// Use only when your network cannot resolve
// MongoDB Atlas SRV records normally.
if (process.env.MONGODB_DNS_SERVERS) {
  const servers = process.env.MONGODB_DNS_SERVERS
    .split(",")
    .map(value => value.trim())
    .filter(Boolean);

  if (servers.length > 0) {
    dns.setServers(servers);

    console.log(
      "Custom MongoDB DNS servers configured"
    );
  }
}

app.disable("x-powered-by");

app.use(helmet());

const developmentOrigins = IS_PRODUCTION
  ? []
  : [
      "http://localhost:8080",
      "http://127.0.0.1:8080",
      "http://192.168.0.147:8080"
    ];

const configuredOrigins = (
  process.env.FRONTEND_URL || ""
)
  .split(",")
  .map(url => url.trim().replace(/\/$/, ""))
  .filter(Boolean);

const allowedOrigins = new Set([
  ...developmentOrigins,
  ...configuredOrigins
]);

if (
  IS_PRODUCTION &&
  configuredOrigins.length === 0
) {
  throw new Error(
    "FRONTEND_URL must be configured in production"
  );
}

app.use(
  cors({
    origin: (origin, callback) => {
      if (
        !origin ||
        allowedOrigins.has(origin)
      ) {
        return callback(null, true);
      }

      return callback(
        new Error("CORS origin not allowed")
      );
    },

    credentials: false,

    methods: [
      "GET",
      "POST",
      "PUT",
      "PATCH",
      "DELETE",
      "OPTIONS"
    ],

    allowedHeaders: [
      "Content-Type",
      "Authorization"
    ]
  })
);

app.use(
  express.json({
    limit: "100kb"
  })
);

// General API protection.
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 300,
  standardHeaders: "draft-7",
  legacyHeaders: false,

  message: {
    error:
      "Too many requests. Please try again later."
  }
});

// Stricter protection for login.
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-7",
  legacyHeaders: false,

  skipSuccessfulRequests: true,

  message: {
    error:
      "Too many login attempts. Please try again later."
  }
});

app.use("/api", apiLimiter);

app.use(
  "/api/auth/login",
  loginLimiter
);

app.get("/api/health", (req, res) => {
  const dbConnected =
    mongoose.connection.readyState === 1;

  return res
    .status(dbConnected ? 200 : 503)
    .json({
      status: dbConnected ? "ok" : "error",
      db: dbConnected
        ? "connected"
        : "disconnected",
      time: new Date().toISOString()
    });
});

app.use(
  "/api/auth",
  require("./src/routes/auth")
);

app.use(
  "/api/users",
  require("./src/routes/users")
);

app.use(
  "/api/venues",
  require("./src/routes/venues")
);

app.use(
  "/api/bookings",
  require("./src/routes/bookings")
);

app.use(
  "/api/notifications",
  require("./src/routes/notifications")
);

app.use(
  "/api/equipment-requests",
  require("./src/routes/equipmentRequests")
);

app.use(
  "/api/compromise-requests",
  require("./src/routes/compromiseRequests")
);

app.use(
  "/api/timeslots",
  require("./src/routes/timeSlots")
);

app.use((req, res) => {
  return res.status(404).json({
    error: "API route not found"
  });
});

app.use((err, req, res, next) => {
  if (res.headersSent) {
    return next(err);
  }

  // Never log raw request bodies, headers or error objects.
  console.error("Request processing failed");

  if (err.type === "entity.parse.failed") {
    return res.status(400).json({
      error: "Invalid JSON request body"
    });
  }

  if (err.type === "entity.too.large") {
    return res.status(413).json({
      error: "Request body is too large"
    });
  }

  if (err.message === "CORS origin not allowed") {
    return res.status(403).json({
      error: "Origin not allowed"
    });
  }

  return res.status(500).json({
    error: "Internal server error"
  });
});

let server;

async function startServer() {
  try {
    await connectDB();

    // Do not accept requests until session indexes exist.
    const Session = require("./src/models/Session");

    await Session.init();
    await Session.createIndexes();

    console.log("Session indexes initialized");

    await new Promise((resolve, reject) => {
      server = app.listen(PORT, HOST);

      server.once("error", reject);

      server.once("listening", () => {
        server.removeListener("error", reject);

        server.on("error", () => {
          console.error("HTTP server error");
          shutdown("SERVER_ERROR");
        });

        resolve();
      });
    });

    console.log("MongoDB connected successfully");
    console.log(`Database: ${mongoose.connection.name}`);
    console.log(`LBS Backend running on ${HOST}:${PORT}`);

  } catch (error) {
    console.error("Backend startup failed");

    process.exit(1);
  }
}

let shuttingDown = false;

async function shutdown(signal) {
  if (shuttingDown) return;

  shuttingDown = true;

  console.log(
    `Received ${signal}. Shutting down...`
  );

  try {
    if (server) {
      await new Promise((resolve, reject) => {
        server.close(error => {
          if (error) reject(error);
          else resolve();
        });
      });
    }

    await mongoose.disconnect();

    console.log("Shutdown completed");

    process.exit(0);

  } catch (error) {
    console.error("Backend shutdown failed");

    process.exit(1);
  }
}

process.on("SIGINT", () => {
  shutdown("SIGINT");
});

process.on("SIGTERM", () => {
  shutdown("SIGTERM");
});

startServer();
