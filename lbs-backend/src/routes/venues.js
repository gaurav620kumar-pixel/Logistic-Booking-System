
const router = require("express").Router();
const { randomUUID } = require("crypto");

const Venue = require("../models/Venue");
const Booking = require("../models/Booking");
const User = require("../models/User");
const auth = require("../middleware/auth");

router.use(auth);

const adminOnly = (req, res, next) => {
  if (req.user.role !== "admin") {
    return res.status(403).json({
      error: "Administrator access required"
    });
  }

  next();
};

const isText = (value) =>
  typeof value === "string" &&
  value.trim().length > 0;

const isNonNegativeInteger = (value) =>
  value !== "" &&
  value !== null &&
  value !== undefined &&
  Number.isInteger(Number(value)) &&
  Number(value) >= 0;

const validateVenue = (data, isCreate = false) => {
  const errors = [];

  if (isCreate || data.name !== undefined) {
    if (!isText(data.name)) {
      errors.push("Valid venue name is required");
    }
  }

  if (isCreate || data.building !== undefined) {
    if (!isText(data.building)) {
      errors.push("Valid building name is required");
    }
  }

  if (isCreate || data.capacity !== undefined) {
    if (
      !isNonNegativeInteger(data.capacity) ||
      Number(data.capacity) < 1
    ) {
      errors.push("Capacity must be a positive integer");
    }
  }

  if (
    data.floor !== undefined &&
    !isNonNegativeInteger(data.floor)
  ) {
    errors.push("Floor must be a non-negative integer");
  }

  if (
    data.status !== undefined &&
    !["available", "occupied", "maintenance"].includes(data.status)
  ) {
    errors.push("Invalid venue status");
  }

  if (
    data.equipment !== undefined &&
    (
      !Array.isArray(data.equipment) ||
      !data.equipment.every(isText)
    )
  ) {
    errors.push("Equipment must be an array of strings");
  }

  if (
    data.assignedStaff !== undefined &&
    (
      typeof data.assignedStaff !== "string"
    )
  ) {
    errors.push("Assigned staff must be a user ID");
  }

  return errors;
};

const handleError = (res, error) => {
  console.error("Venue route error:", error);

  if (error.code === 11000) {
    return res.status(409).json({
      error: "Venue ID already exists"
    });
  }

  if (error.name === "ValidationError") {
    return res.status(400).json({
      error: "Invalid venue data"
    });
  }

  return res.status(500).json({
    error: "Unable to process venue request"
  });
};

router.get("/", async (req, res) => {
  try {
    const venues = await Venue.find({})
      .select("-__v")
      .lean();

    return res.json(venues);
  } catch (error) {
    return handleError(res, error);
  }
});

router.get("/:id/status", async (req, res) => {
  try {
    const venue = await Venue.findOne({
      id: req.params.id
    })
      .select("status -_id")
      .lean();

    if (!venue) {
      return res.status(404).json({
        error: "Venue not found"
      });
    }

    return res.json({
      status: venue.status
    });
  } catch (error) {
    return handleError(res, error);
  }
});

router.post("/", adminOnly, async (req, res) => {
  try {
    const data = req.body || {};
    const errors = validateVenue(data, true);

    if (errors.length) {
      return res.status(400).json({
        error: errors.join(", ")
      });
    }

    const assignedStaff = data.assignedStaff || "";

    if (assignedStaff) {
      const staff = await User.findOne({
        id: assignedStaff,
        role: "staff"
      });

      if (!staff) {
        return res.status(400).json({
          error: "Assigned staff member not found"
        });
      }
    }

    const venue = await Venue.create({
      id: `v-${randomUUID()}`,
      name: data.name.trim(),
      type: data.type || "classroom",
      capacity: Number(data.capacity),
      building: data.building.trim(),
      floor: data.floor === undefined
        ? 0
        : Number(data.floor),
      status: data.status || "available",
      equipment: data.equipment || [],
      assignedStaff
    });

    return res.status(201).json(venue);

  } catch (error) {
    return handleError(res, error);
  }
});

router.put("/:id", adminOnly, async (req, res) => {
  try {
    const data = req.body || {};

    const allowedFields = [
      "name",
      "type",
      "capacity",
      "building",
      "floor",
      "status",
      "equipment",
      "assignedStaff"
    ];

    const updates = {};

    for (const field of allowedFields) {
      if (data[field] !== undefined) {
        updates[field] = data[field];
      }
    }

    if (!Object.keys(updates).length) {
      return res.status(400).json({
        error: "No valid fields provided"
      });
    }

    const errors = validateVenue(updates);

    if (errors.length) {
      return res.status(400).json({
        error: errors.join(", ")
      });
    }

    if (updates.assignedStaff) {
      const staff = await User.findOne({
        id: updates.assignedStaff,
        role: "staff"
      });

      if (!staff) {
        return res.status(400).json({
          error: "Assigned staff member not found"
        });
      }
    }

    if (updates.name !== undefined) {
      updates.name = updates.name.trim();
    }

    if (updates.building !== undefined) {
      updates.building = updates.building.trim();
    }

    if (updates.capacity !== undefined) {
      updates.capacity = Number(updates.capacity);
    }

    if (updates.floor !== undefined) {
      updates.floor = Number(updates.floor);
    }

    const venue = await Venue.findOneAndUpdate(
      { id: req.params.id },
      { $set: updates },
      {
        returnDocument: "after",
        runValidators: true,
        projection: { __v: 0 }
      }
    );

    if (!venue) {
      return res.status(404).json({
        error: "Venue not found"
      });
    }

    return res.json(venue);

  } catch (error) {
    return handleError(res, error);
  }
});

router.delete("/:id", adminOnly, async (req, res) => {
  try {
    const venue = await Venue.findOne({
      id: req.params.id
    });

    if (!venue) {
      return res.status(404).json({
        error: "Venue not found"
      });
    }

    // Preserve historical and current bookings.
    const bookingExists = await Booking.exists({
      venueId: venue.id
    });

    if (bookingExists) {
      return res.status(409).json({
        error:
          "This venue has booking history and cannot be deleted. Set its status to maintenance instead."
      });
    }

    await Venue.deleteOne({
      id: venue.id
    });

    return res.json({
      success: true
    });

  } catch (error) {
    return handleError(res, error);
  }
});

module.exports = router;
