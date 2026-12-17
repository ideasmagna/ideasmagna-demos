export async function getCalendarStatus() {
  try {
    const res = await fetch('/api/calendar/status')
    return await res.json()
  } catch {
    return { configured: false }
  }
}

export async function fetchCalendarEvents(calendarId) {
  try {
    const res = await fetch(`/api/calendar/events?calendarId=${encodeURIComponent(calendarId)}`)
    return await res.json()
  } catch {
    return { ok: false, error: 'No se pudo contactar /api/calendar/events' }
  }
}

export async function bookCalendarEvent(payload) {
  try {
    const res = await fetch('/api/calendar/book', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
    return await res.json()
  } catch {
    return { ok: false, error: 'No se pudo contactar /api/calendar/book' }
  }
}
