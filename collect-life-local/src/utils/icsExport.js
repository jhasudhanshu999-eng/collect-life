/**
 * Pure client-side RFC 5545 (.ics) Calendar generator ($0 cost, zero dependencies).
 * Compatible with Google Calendar, Apple Calendar, and Outlook.
 */

function escapeIcsText(value) {
  return String(value || '')
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

function formatIcsDateValue(dateStr) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateStr || '').trim());
  if (match) {
    return `${match[1]}${match[2]}${match[3]}`;
  }
  const fallback = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  const y = fallback.getUTCFullYear();
  const m = String(fallback.getUTCMonth() + 1).padStart(2, '0');
  const d = String(fallback.getUTCDate()).padStart(2, '0');
  return `${y}${m}${d}`;
}

function nextDayIcsDateValue(yyyymmdd) {
  const year = Number(yyyymmdd.slice(0, 4));
  const month = Number(yyyymmdd.slice(4, 6)) - 1;
  const day = Number(yyyymmdd.slice(6, 8));
  const next = new Date(Date.UTC(year, month, day + 1));
  const y = next.getUTCFullYear();
  const m = String(next.getUTCMonth() + 1).padStart(2, '0');
  const d = String(next.getUTCDate()).padStart(2, '0');
  return `${y}${m}${d}`;
}

function formatUtcStamp(date = new Date()) {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  const hh = String(date.getUTCHours()).padStart(2, '0');
  const mm = String(date.getUTCMinutes()).padStart(2, '0');
  const ss = String(date.getUTCSeconds()).padStart(2, '0');
  return `${y}${m}${d}T${hh}${mm}${ss}Z`;
}

/**
 * Generates an RFC 5545 VCALENDAR string from one or more events/tasks.
 * Each entry supports: { id, title, dueDate, description, url, location }.
 */
export function buildIcsContent(eventsInput, calendarName = 'collect-life Deadlines') {
  const list = Array.isArray(eventsInput) ? eventsInput : [eventsInput];
  const stamp = formatUtcStamp(new Date());

  const blocks = list
    .filter((ev) => ev && ev.title)
    .map((ev, index) => {
      const startDate = formatIcsDateValue(ev.dueDate || ev.deadline);
      const endDate = nextDayIcsDateValue(startDate);
      const uid = `${String(ev.id || `task-${index}`).replace(/[^a-zA-Z0-9_-]/g, '')}@collect-life.app`;

      const descParts = [
        ev.description || '',
        ev.url ? `Official Link: ${ev.url}` : '',
        'Exported from collect-life ($0 Student Opportunities Hub)',
      ].filter(Boolean);

      return [
        'BEGIN:VEVENT',
        `UID:${uid}`,
        `DTSTAMP:${stamp}`,
        `DTSTART;VALUE=DATE:${startDate}`,
        `DTEND;VALUE=DATE:${endDate}`,
        `SUMMARY:${escapeIcsText(ev.title)}`,
        `DESCRIPTION:${escapeIcsText(descParts.join('\n'))}`,
        ...(ev.location ? [`LOCATION:${escapeIcsText(ev.location)}`] : []),
        ...(ev.url ? [`URL:${ev.url}`] : []),
        'BEGIN:VALARM',
        'TRIGGER:-P1D',
        'ACTION:DISPLAY',
        `DESCRIPTION:${escapeIcsText(`Reminder: ${ev.title}`)}`,
        'END:VALARM',
        'END:VEVENT',
      ].join('\r\n');
    });

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//collect-life//Student Deadlines & Reminders//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsText(calendarName)}`,
    ...blocks,
    'END:VCALENDAR',
    '',
  ].join('\r\n');
}

/**
 * Triggers a pure client-side .ics download in the browser.
 */
export function downloadIcsCalendar(eventsInput, filename = 'collect-life-reminders.ics') {
  const content = buildIcsContent(eventsInput);
  if (typeof document === 'undefined' || typeof Blob === 'undefined') {
    return content;
  }
  const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename.endsWith('.ics') ? filename : `${filename}.ics`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
  return content;
}
