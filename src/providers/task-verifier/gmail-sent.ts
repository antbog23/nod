import { AppRecordVerifier, type RecordLookup } from './app-record.ts';

/**
 * Verifies "send an email" claims by re-reading the sent message in Gmail.
 * The ref is the Gmail message id the working agent recorded when it sent
 * the mail. The lookup is the adapter over nod's Gmail app connection.
 */
export function gmailSentVerifier(lookup: RecordLookup | null): AppRecordVerifier {
  return new AppRecordVerifier('gmail', 'message_record', lookup);
}

/** Adapter seam: build a lookup from a connected Gmail app when it exists. */
export function sentMessageSummary(message: { subject?: string; to?: string; snippet?: string }) {
  const to = message.to ? ` to ${message.to}` : '';
  const subject = message.subject ? ` "${message.subject}"` : '';
  const snippet = message.snippet ? `: ${message.snippet}` : '';
  return `Sent mail${subject}${to}${snippet}`;
}
