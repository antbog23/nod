import { AppRecordVerifier, type RecordLookup } from './app-record.ts';

/**
 * Verifies calendar claims (move the meeting, create the event) by re-reading
 * the event record. The ref is the event id the working agent recorded.
 */
export function calendarEventVerifier(lookup: RecordLookup | null): AppRecordVerifier {
  return new AppRecordVerifier('calendar', 'app_record', lookup);
}

/** Adapter seam: build a lookup summary from a connected calendar app event. */
export function eventSummary(event: { title?: string; when?: string; organizer?: string }) {
  const title = event.title ?? 'Event';
  const when = event.when ? ` at ${event.when}` : '';
  const organizer = event.organizer ? ` (organizer ${event.organizer})` : '';
  return `${title}${when}${organizer}`;
}
