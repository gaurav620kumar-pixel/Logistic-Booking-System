
const router = require('express').Router();

const TimeSlot = require('../models/TimeSlot');
const auth = require('../middleware/auth');

// All time-slot requests require authentication.
router.use(auth);

// GET /api/timeslots
router.get('/', async (req, res) => {

  try {

    const slots = await TimeSlot.find(
      {},
      { __v: 0 }
    ).sort({ id: 1 });

    return res.status(200).json(slots);

  } catch {

    // Keep internal database errors out of API responses.
    console.error('Failed to retrieve booking time slots.');

    return res.status(500).json({
      error: 'Unable to retrieve booking time slots.'
    });

  }

});

module.exports = router;
