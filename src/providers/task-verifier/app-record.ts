import type {
  VerificationContract,
  VerifierResult,
  TaskVerifier,
} from '../../ports/task-verifier.ts';
import type { EvidenceKind, EvidenceRef } from '../../shared/task-outcome.ts';

/**
 * A lookup re-reads a record in a real app and returns what it observes.
 * It returns null when the record is absent. It throws when the app itself
 * cannot be reached; runVerification degrades that to unverified with the cause.
 */
export type RecordLookup = (ref: string) => Promise<{ summary: string } | null>;

/**
 * Verifier for app records (calendar events, sent mail, anything addressable
 * by a stable ref). The app-specific part is the lookup, always an adapter
 * over the real provider connection. `lookup === null` means the app is not
 * connected: report honestly, never fail or verify blindly.
 */
export class AppRecordVerifier implements TaskVerifier {
  readonly app: string;
  private readonly kind: EvidenceKind;
  private readonly lookup: RecordLookup | null;

  constructor(app: string, kind: EvidenceKind, lookup: RecordLookup | null) {
    this.app = app;
    this.kind = kind;
    this.lookup = lookup;
  }

  supports(contract: VerificationContract): boolean {
    return contract.app === this.app;
  }

  async verify(contract: VerificationContract): Promise<VerifierResult> {
    if (this.lookup === null) {
      return {
        outcome: 'unverified',
        evidence: [],
        reason: `App ${this.app} is not connected, so its records cannot be re-read`,
      };
    }
    const record = await this.lookup(contract.expectedRef);
    if (record === null) {
      return {
        outcome: 'failed',
        evidence: [],
        reason: `Record ${contract.expectedRef} is absent in app ${this.app}`,
      };
    }
    const evidence: EvidenceRef = {
      kind: this.kind,
      app: this.app,
      ref: contract.expectedRef,
      observedAt: new Date().toISOString(),
      summary: record.summary,
    };
    return {
      outcome: 'verified',
      evidence: [evidence],
      reason: `Re-read record ${contract.expectedRef} in app ${this.app}`,
    };
  }
}
