import type {
  VerificationContract,
  VerifierResult,
  TaskVerifier,
} from '../../ports/task-verifier.ts';
import type { EvidenceRef } from '../../shared/task-outcome.ts';

export class StubAppRecordVerifier implements TaskVerifier {
  readonly app: string;

  private readonly records: Map<string, Record<string, unknown>>;

  constructor(app: string, records: Map<string, Record<string, unknown>>) {
    this.app = app;
    this.records = records;
  }

  supports(contract: VerificationContract): boolean {
    return contract.app === this.app;
  }

  async verify(contract: VerificationContract): Promise<VerifierResult> {
    const record = this.records.get(contract.expectedRef);
    if (record === undefined) {
      return {
        outcome: 'failed',
        evidence: [],
        reason: `Record ${contract.expectedRef} is absent in app ${this.app}`,
      };
    }
    const evidence: EvidenceRef = {
      kind: 'app_record',
      app: this.app,
      ref: contract.expectedRef,
      observedAt: new Date().toISOString(),
      summary: String(record['summary'] ?? `Record ${contract.expectedRef} re-read in ${this.app}`),
    };
    return {
      outcome: 'verified',
      evidence: [evidence],
      reason: `Re-read record ${contract.expectedRef} in app ${this.app}`,
    };
  }
}
