import type {
  TaskOutcome,
  TaskVerification,
  EvidenceKind,
  EvidenceRef,
} from '../shared/task-outcome.ts';

export interface VerificationContract {
  taskId: string;
  claimedOutcome: string;
  expectedEvidence: EvidenceKind[];
  app: string;
  expectedRef: string;
}

export interface VerifierResult {
  outcome: TaskOutcome;
  evidence: EvidenceRef[];
  reason: string;
}

export interface TaskVerifier {
  readonly app: string;
  supports(contract: VerificationContract): boolean;
  verify(contract: VerificationContract): Promise<VerifierResult>;
}

export type VerifierSelection = (contract: VerificationContract) => TaskVerifier | null;

export class NoVerifierForAppError extends Error {
  constructor(app: string) {
    super(`No verifier is registered for app ${app}`);
    this.name = 'NoVerifierForAppError';
  }
}

export async function runVerification(
  selection: VerifierSelection,
  contract: VerificationContract,
): Promise<TaskVerification> {
  const verifier = selection(contract);
  if (verifier === null) {
    throw new NoVerifierForAppError(contract.app);
  }
  const startedAt = new Date().toISOString();
  try {
    const result = await verifier.verify(contract);
    if (result.outcome === 'verified' && result.evidence.length === 0) {
      return {
        status: 'unverified',
        evidence: [],
        checkedAt: startedAt,
        reason: `Verifier for app ${contract.app} claimed verified without recording evidence (${result.reason})`,
      };
    }
    return {
      status: result.outcome,
      evidence: result.evidence,
      checkedAt: startedAt,
      reason: result.reason,
    };
  } catch (error) {
    const cause = error instanceof Error ? error.message : String(error);
    return {
      status: 'unverified',
      evidence: [],
      checkedAt: startedAt,
      reason: `Verifier for app ${contract.app} failed: ${cause}`,
    };
  }
}
