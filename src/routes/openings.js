const express = require('express');
const router = express.Router();
const { getOpeningsByDate } = require('../calendarService');

// GET /api/openings?date=YYYY-MM-DD
router.get('/', (req, res) => {
  const { date } = req.query;

  if (!date) {
    return res.status(400).json({
      error: 'date query parameter is required. Use YYYY-MM-DD.',
    });
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return res.status(400).json({
      error: 'Invalid date format. Use YYYY-MM-DD.',
    });
  }

  const openings = getOpeningsByDate(date);
  return res.json({
    date,
    count: openings.length,
    openings,
  });
});

module.exports = router;
