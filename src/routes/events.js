const express = require('express');
const router = express.Router();
const { getEventsByDate, getAllEvents, getSyncStatus } = require('../calendarService');

// GET /api/events?date=YYYY-MM-DD&source=appointments|shifts
// GET /api/events?date=YYYY-MM-DD&source=all|appointments|shifts
router.get('/', (req, res) => {
  const { date, source } = req.query;
  const feed = source === 'shifts' ? 'shifts' : source === 'appointments' ? 'appointments' : 'all';

  if (!date) {
    const events = getAllEvents(feed);
    return res.json({
      source: feed,
      count: events.length,
      events,
    });
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return res.status(400).json({
      error: 'Invalid date format. Use YYYY-MM-DD.',
    });
  }

  const events = getEventsByDate(date, feed);
  return res.json({
    date,
    source: feed,
    count: events.length,
    events,
  });
});

// GET /api/events/status
router.get('/status', (req, res) => {
  res.json(getSyncStatus());
});

module.exports = router;
