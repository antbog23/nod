export type TaskOutcome = 'verified' | 'failed' | 'unverified';

export type EvidenceKind =
  | 'app_record'
  | 'page_observation'
  | 'file_check'
  | 'message_record';

export interface EvidenceRef {
  kind: EvidenceKind;
  app: string;
  ref: string;
  observedAt: string;
  summary: string;
}

export interface TaskVerification {
  status: TaskOutcome;
  evidence: EvidenceRef[];
  checkedAt: string;
  reason: string;
}

export function taskOutcomeFromVerification(verification: TaskVerification): TaskOutcome {
  return verification.status;
}

export function renderOutcome(verification: TaskVerification): string {
  if (verification.status === 'verified' && verification.evidence.length > 0) {
    const first = verification.evidence[0];
    return `Checked: ${first.summary} (${first.app}, ${first.observedAt})`;
  }
  if (verification.status === 'verified') {
    return 'Checked without evidence recorded';
  }
  if (verification.status === 'failed') {
    return `Failed: ${verification.reason}`;
  }
  return `Done, but unconfirmed: ${verification.reason}`;
}

export function mergeVerifications(
  previous: TaskVerification | null,
  next: TaskVerification
): TaskVerification {
  if (previous === null) {
    return next;
  }
  if (next.status === 'verified') {
    return next;
  }
  if (next.status === 'failed' && previous.status === 'verified') {
    return {
      ...next,
      reason: `${next.reason}; previously verified at ${previous.checkedAt}`,
    };
  }
  return next;
}
