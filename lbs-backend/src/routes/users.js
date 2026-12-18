
const router = require('express').Router();
const { randomUUID } = require('node:crypto');
const bcrypt = require('bcryptjs');

const User = require('../models/User');
const auth = require('../middleware/auth');

router.use(auth);

const ALLOWED_ROLES = ['admin', 'faculty', 'staff'];

const isAdmin = (req, res, next) => {
  if (req.user.role !== 'admin') {
    return res.status(403).json({
      error: 'Administrator access required'
    });
  }

  next();
};

const validEmail = (email) =>
  typeof email === 'string' &&
  email.length <= 254 &&
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

const cleanString = (value) =>
  typeof value === 'string' ? value.trim() : '';

const safeUser = (user) => {
  const data = user.toObject();
  delete data.password;
  delete data.__v;
  return data;
};

const handleError = (res, error) => {
  if (error.code === 11000) {
    return res.status(409).json({
      error: 'A user with this email already exists'
    });
  }

  console.error('User management error:', error);

  return res.status(500).json({
    error: 'Unable to process user request'
  });
};

router.get('/', isAdmin, async (req, res) => {
  try {
    const users = await User.find(
      {},
      { password: 0, __v: 0 }
    )
      .sort({ name: 1 })
      .lean();

    return res.json(users);
  } catch (error) {
    return handleError(res, error);
  }
});

router.post('/', isAdmin, async (req, res) => {
  try {
    const {
      name,
      email,
      phone,
      department,
      role,
      password
    } = req.body || {};

    const cleanName = cleanString(name);
    const cleanEmail = cleanString(email).toLowerCase();
    const cleanDepartment = cleanString(department);
    const cleanPhone = cleanString(phone);

    if (
      !cleanName ||
      !validEmail(cleanEmail) ||
      !cleanDepartment ||
      !ALLOWED_ROLES.includes(role)
    ) {
      return res.status(400).json({
        error:
          'Valid name, email, department and role are required'
      });
    }

    if (
      typeof password !== 'string' ||
      password.length < 12 ||
      Buffer.byteLength(password, "utf8") > 72
    ) {
      return res.status(400).json({
        error:
          'Password must contain at least 12 characters and at most 72 UTF-8 bytes'
      });
    }

    const existingUser = await User.findOne({
      email: cleanEmail
    });

    if (existingUser) {
      return res.status(409).json({
        error: 'A user with this email already exists'
      });
    }

    const hashedPassword = await bcrypt.hash(
      password,
      12
    );

    const user = await User.create({
      id: `u-${randomUUID()}`,
      name: cleanName,
      email: cleanEmail,
      phone: cleanPhone,
      department: cleanDepartment,
      role,
      password: hashedPassword
    });

    return res.status(201).json(safeUser(user));

  } catch (error) {
    return handleError(res, error);
  }
});

router.put('/:id', isAdmin, async (req, res) => {
  try {
    const user = await User.findOne({
      id: req.params.id
    });

    if (!user) {
      return res.status(404).json({
        error: 'User not found'
      });
    }

    const allowedFields = [
      'name',
      'email',
      'phone',
      'department',
      'role'
    ];

    const updates = {};

    for (const field of allowedFields) {
      if (req.body?.[field] !== undefined) {
        if (typeof req.body[field] !== 'string') {
          return res.status(400).json({
            error: `${field} must be a string`
          });
        }

        updates[field] = req.body[field].trim();
      }
    }

    if (updates.email !== undefined) {
      updates.email = updates.email.toLowerCase();

      if (!validEmail(updates.email)) {
        return res.status(400).json({
          error: 'Invalid email address'
        });
      }

      const existing = await User.findOne({
        email: updates.email,
        id: { $ne: user.id }
      });

      if (existing) {
        return res.status(409).json({
          error: 'Email is already in use'
        });
      }
    }

    if (
      updates.role !== undefined &&
      !ALLOWED_ROLES.includes(updates.role)
    ) {
      return res.status(400).json({
        error: 'Invalid user role'
      });
    }

    for (const field of ['name', 'department']) {
      if (
        updates[field] !== undefined &&
        !updates[field]
      ) {
        return res.status(400).json({
          error: `${field} cannot be empty`
        });
      }
    }

    // Prevent an admin from removing their
    // own administrator permissions.
    if (
      user.id === req.user.id &&
      updates.role !== undefined &&
      updates.role !== 'admin'
    ) {
      return res.status(403).json({
        error:
          'You cannot remove your own administrator role'
      });
    }

    Object.assign(user, updates);

    await user.save();

    return res.json(safeUser(user));

  } catch (error) {
    return handleError(res, error);
  }
});

router.delete('/:id', isAdmin, async (req, res) => {
  try {
    const user = await User.findOne({
      id: req.params.id
    });

    if (!user) {
      return res.status(404).json({
        error: 'User not found'
      });
    }

    // Prevent self-deletion.
    if (user.id === req.user.id) {
      return res.status(403).json({
        error:
          'You cannot delete your own administrator account'
      });
    }

    // Prevent deleting the last administrator.
    if (user.role === 'admin') {
      const adminCount = await User.countDocuments({
        role: 'admin'
      });

      if (adminCount <= 1) {
        return res.status(409).json({
          error:
            'Cannot delete the last administrator'
        });
      }
    }

    await User.deleteOne({
      id: user.id
    });

    return res.json({
      success: true
    });

  } catch (error) {
    return handleError(res, error);
  }
});

module.exports = router;
