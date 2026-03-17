const ical = require('node-ical');

let shiftsCache = [];
let appointmentsCache = [];
let lastSyncTime = null;

function parseIcalEvents(data) {
  const events = [];
  for (const key of Object.keys(data)) {
    const event = data[key];
    if (event.type !== 'VEVENT') continue;

    const summary = event.summary || '(No title)';
    const parsed = parseSummary(summary);

    events.push({
      uid: event.uid,
      summary,
      patientName: parsed.patientName,
      appointmentType: parsed.appointmentType,
      duration: parsed.duration,
      isBreak: parsed.isBreak,
      description: event.description || '',
      location: event.location || '',
      start: new Date(event.start),
      end: new Date(event.end),
      status: event.status || '',
      allDay: event.datetype === 'date',
    });
  }
  return events;
}

function parseSummary(summary) {
  if (summary.startsWith('Break')) {
    return { patientName: null, appointmentType: null, duration: null, isBreak: true };
  }

  // Pattern: "Name L. (Appointment Type – Duration)"
  const match = summary.match(/^(.+?)\s*\((.+?)\s*[–-]\s*(\d+\s*Minutes)\)$/);
  if (match) {
    return {
      patientName: match[1].trim(),
      appointmentType: match[2].trim(),
      duration: match[3].trim(),
      isBreak: false,
    };
  }

  return { patientName: null, appointmentType: null, duration: null, isBreak: false };
}

async function fetchBothCalendars() {
  const shiftsUrl = process.env.ICAL_SHIFTS_URL;
  const appointmentsUrl = process.env.ICAL_APPOINTMENTS_URL;

  if (!shiftsUrl || !appointmentsUrl) {
    console.error('ICAL_SHIFTS_URL and ICAL_APPOINTMENTS_URL must both be configured');
    return;
  }

  try {
    const [shiftsData, appointmentsData] = await Promise.all([
      ical.async.fromURL(shiftsUrl),
      ical.async.fromURL(appointmentsUrl),
    ]);

    shiftsCache = parseIcalEvents(shiftsData);
    appointmentsCache = parseIcalEvents(appointmentsData);
    lastSyncTime = new Date();
    console.log(
      `Synced: ${shiftsCache.length} shifts, ${appointmentsCache.length} appointments at ${lastSyncTime.toISOString()}`
    );
  } catch (err) {
    console.error('Failed to fetch calendars:', err.message);
  }
}

function getEventsByDate(dateString, source = 'all') {
  const queryDate = new Date(dateString + 'T00:00:00');
  const nextDay = new Date(queryDate);
  nextDay.setDate(nextDay.getDate() + 1);

  const caches =
    source === 'shifts' ? [shiftsCache] :
    source === 'appointments' ? [appointmentsCache] :
    [shiftsCache, appointmentsCache];

  const results = [];
  for (const cache of caches) {
    for (const event of cache) {
      if (event.start < nextDay && event.end > queryDate) {
        results.push(event);
      }
    }
  }
  return results.sort((a, b) => a.start - b.start);
}

function getOpeningsByDate(dateString) {
  const queryDate = new Date(dateString + 'T00:00:00');
  const nextDay = new Date(queryDate);
  nextDay.setDate(nextDay.getDate() + 1);

  // Get shifts for this day
  const dayShifts = shiftsCache.filter((s) => s.start < nextDay && s.end > queryDate);

  // Get appointments+breaks for this day
  const dayBooked = appointmentsCache.filter((a) => a.start < nextDay && a.end > queryDate);

  const openings = [];

  for (const shift of dayShifts) {
    // Clamp shift to the query day
    const shiftStart = shift.start < queryDate ? queryDate : shift.start;
    const shiftEnd = shift.end > nextDay ? nextDay : shift.end;

    // Find booked slots that overlap this shift
    const overlapping = dayBooked
      .filter((a) => a.start < shiftEnd && a.end > shiftStart)
      .sort((a, b) => a.start - b.start);

    // Walk through the shift and find gaps
    let cursor = shiftStart.getTime();
    const end = shiftEnd.getTime();

    for (const booked of overlapping) {
      const bookedStart = Math.max(booked.start.getTime(), cursor);
      const bookedEnd = booked.end.getTime();

      if (bookedStart > cursor) {
        openings.push({
          start: new Date(cursor),
          end: new Date(bookedStart),
          durationMinutes: (bookedStart - cursor) / 60000,
        });
      }
      cursor = Math.max(cursor, bookedEnd);
    }

    // Remaining time after last booking
    if (cursor < end) {
      openings.push({
        start: new Date(cursor),
        end: new Date(end),
        durationMinutes: (end - cursor) / 60000,
      });
    }
  }

  return openings;
}

function getAllEvents(source = 'all') {
  if (source === 'shifts') return shiftsCache;
  if (source === 'appointments') return appointmentsCache;
  return [...shiftsCache, ...appointmentsCache].sort((a, b) => a.start - b.start);
}

function getSyncStatus() {
  return {
    lastSyncTime,
    shiftsCount: shiftsCache.length,
    appointmentsCount: appointmentsCache.length,
  };
}

function startSync() {
  fetchBothCalendars();

  const interval = parseInt(process.env.REFRESH_INTERVAL_MS, 10) || 300000;
  setInterval(fetchBothCalendars, interval);
  console.log(`Calendar refresh scheduled every ${interval / 1000}s`);
}

module.exports = { startSync, getEventsByDate, getOpeningsByDate, getAllEvents, getSyncStatus };
