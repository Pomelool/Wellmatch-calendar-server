require('dotenv').config();
const express = require('express');
const { startSync } = require('./calendarService');
const eventsRouter = require('./routes/events');
const openingsRouter = require('./routes/openings');

const app = express();
const PORT = process.env.PORT || 3000;

app.use('/api/events', eventsRouter);
app.use('/api/openings', openingsRouter);

app.get('/health', (req, res) => res.json({ status: 'ok' }));

startSync();

app.listen(PORT, () => {
  console.log(`Daycare server listening on port ${PORT}`);
});
