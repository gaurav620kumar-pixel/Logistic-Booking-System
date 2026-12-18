
const router = require("express").Router();
const { randomUUID } = require("node:crypto");

const Notification = require("../models/Notification");
const User = require("../models/User");
const auth = require("../middleware/auth");

router.use(auth);

function handleError(res, error, message) {
  if (error.name === "ValidationError") {
    return res.status(400).json({
      error: "Invalid notification data"
    });
  }

  if (error.code === 11000) {
    return res.status(409).json({
      error: "Duplicate notification"
    });
  }

  console.error(message, error);

  return res.status(500).json({
    error: message
  });
}

router.get("/", async (req, res) => {
  try {
    const notifications = await Notification.find({
      userId: req.user.id
    })
      .select("-__v")
      .sort({ createdAt: -1 })
      .lean();

    return res.json(notifications);

  } catch (error) {
    return handleError(
      res,
      error,
      "Failed to fetch notifications"
    );
  }
});

router.post("/", async (req, res) => {
  try {
    if (req.user.role !== "admin") {
      return res.status(403).json({
        error:
          "Only administrators can create notifications"
      });
    }

    const {
      userId,
      title,
      message,
      type
    } = req.body || {};

    if (
      typeof userId !== "string" ||
      !userId.trim() ||
      typeof title !== "string" ||
      !title.trim() ||
      typeof message !== "string" ||
      !message.trim()
    ) {
      return res.status(400).json({
        error:
          "Valid userId, title and message are required"
      });
    }

    if (
      title.trim().length > 200 ||
      message.trim().length > 3000
    ) {
      return res.status(400).json({
        error:
          "Notification title or message is too long"
      });
    }

    const allowedTypes = [
      "system",
      "booking",
      "request",
      "cancellation",
      "equipment",
      "maintenance"
    ];

    const notificationType = type ?? "system";

    if (
      typeof notificationType !== "string" ||
      !allowedTypes.includes(notificationType)
    ) {
      return res.status(400).json({
        error: "Invalid notification type"
      });
    }

    // Ensure recipient exists.
    const recipient = await User.exists({
      id: userId.trim()
    });

    if (!recipient) {
      return res.status(404).json({
        error: "Notification recipient not found"
      });
    }

    const notification = await Notification.create({
      id: `n${randomUUID()}`,
      userId: userId.trim(),
      title: title.trim(),
      message: message.trim(),
      type: notificationType,
      read: false,
      createdAt: new Date().toISOString()
    });

    return res.status(201).json(notification);

  } catch (error) {
    return handleError(
      res,
      error,
      "Failed to create notification"
    );
  }
});

router.put("/read-all", async (req, res) => {
  try {
    const result = await Notification.updateMany(
      {
        userId: req.user.id,
        read: false
      },
      {
        $set: { read: true }
      }
    );

    return res.json({
      success: true,
      modifiedCount: result.modifiedCount
    });

  } catch (error) {
    return handleError(
      res,
      error,
      "Failed to mark notifications as read"
    );
  }
});

router.put("/:id/read", async (req, res) => {
  try {
    const notification = await Notification.findOneAndUpdate(
      {
        id: req.params.id,
        userId: req.user.id
      },
      {
        $set: { read: true }
      },
      {
        returnDocument: "after",
        runValidators: true
      }
    );

    if (!notification) {
      return res.status(404).json({
        error: "Notification not found"
      });
    }

    return res.json({
      success: true
    });

  } catch (error) {
    return handleError(
      res,
      error,
      "Failed to mark notification as read"
    );
  }
});

module.exports = router;
