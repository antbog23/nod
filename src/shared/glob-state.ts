import type { TaskVerification, TaskOutcome } from './task-outcome.ts';

export type GlobState =
  | 'idle'
  | 'working'
  | 'needs_you'
  | 'verified'
  | 'unverified'
  | 'failed'
  | 'stuck'
  | 'asleep';

export type TaskLedgerStatus =
  | 'queued'
  | 'working'
  | 'needs_you'
  | 'waiting'
  | 'scheduled'
  | 'failed'
  | 'done'
  | 'cancelled';

export interface GlobStateInput {
  taskStatus: TaskLedgerStatus;
  verification: TaskVerification | null;
  quietHours: boolean;
}

export function globState(input: GlobStateInput): GlobState {
  if (input.quietHours) {
    return 'asleep';
  }
  if (input.taskStatus === 'needs_you') {
    return 'needs_you';
  }
  if (input.taskStatus === 'failed') {
    return 'failed';
  }
  if (input.taskStatus === 'working' || input.taskStatus === 'waiting') {
    return 'working';
  }
  if (input.taskStatus === 'done') {
    return globVerifiedRendering(input.verification);
  }
  return 'idle';
}

export function globVerifiedRendering(verification: TaskVerification | null): GlobState {
  if (verification === null) {
    return 'unverified';
  }
  if (verification.status === 'verified' && verification.evidence.length > 0) {
    return 'verified';
  }
  if (verification.status === 'failed') {
    return 'failed';
  }
  return 'unverified';
}

export function assertNoFalseSuccess(verification: TaskVerification): TaskOutcome {
  if (verification.status === 'verified' && verification.evidence.length === 0) {
    throw new Error('A verified rendering requires recorded evidence');
  }
  return verification.status;
}
