
const mongoose = require("mongoose");

mongoose.set("strictQuery", true);

let connectionPromise = null;

const connectDB = async () => {
  const mongoURI = process.env.MONGO_URI;

  if (!mongoURI) {
    throw new Error(
      "MONGO_URI is missing from environment variables"
    );
  }

  // Already connected
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  // Reuse an ongoing connection attempt.
  if (connectionPromise) {
    return connectionPromise;
  }

  connectionPromise = mongoose.connect(mongoURI, {
    serverSelectionTimeoutMS: 15000,
    connectTimeoutMS: 15000,
    socketTimeoutMS: 45000,
    maxPoolSize: 10,
    minPoolSize: 0,
    maxIdleTimeMS: 30000
  });

  try {
    await connectionPromise;

    console.log(
      "MongoDB connected successfully"
    );

    console.log(
      "Database:",
      mongoose.connection.name
    );

    return mongoose.connection;

  } catch (error) {
    console.error("MongoDB connection failed");

    throw error;

  } finally {
    connectionPromise = null;
  }
};

mongoose.connection.on("disconnected", () => {
  console.warn(
    "MongoDB disconnected"
  );
});

mongoose.connection.on("reconnected", () => {
  console.log(
    "MongoDB reconnected successfully"
  );
});

mongoose.connection.on("error", (error) => {
  console.error("MongoDB connection error");
});

module.exports = connectDB;
