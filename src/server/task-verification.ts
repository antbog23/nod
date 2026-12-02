import type { Pool, PoolClient } from 'pg';
import type { TaskVerification } from '../shared/task-outcome.ts';

export interface VerificationColumns {
  verification_status: TaskVerification['status'] | null;
  verification_evidence: unknown;
  verification_checked_at: Date | null;
  verification_reason: string | null;
}

export function toTaskVerification(row: VerificationColumns): TaskVerification | null {
  if (row.verification_status === null) return null;
  return {
    status: row.verification_status,
    evidence: Array.isArray(row.verification_evidence)
      ? (row.verification_evidence as TaskVerification['evidence'])
      : [],
    checkedAt: row.verification_checked_at?.toISOString() ?? '',
    reason: row.verification_reason ?? '',
  };
}

export async function markUnverified(client: PoolClient, taskId: string, ownerId: string) {
  await client.query(
    `UPDATE tasks SET verification_status='unverified', verification_evidence='[]'::jsonb,
     verification_checked_at=now(), verification_reason='Closed without verification yet'
     WHERE id=$1 AND owner_id=$2 AND state='done'`,
    [taskId, ownerId],
  );
}

export async function recordVerification(
  pool: Pool,
  taskId: string,
  ownerId: string,
  verification: TaskVerification,
) {
  if (verification.status === 'verified' && verification.evidence.length === 0) {
    throw new Error('A verified task requires recorded evidence');
  }
  const updated = await pool.query(
    `UPDATE tasks SET verification_status=$3, verification_evidence=$4::jsonb,
     verification_checked_at=$5, verification_reason=$6, updated_at=now()
     WHERE id=$1 AND owner_id=$2 AND state='done'
       AND (verification_status IS DISTINCT FROM $3 OR verification_reason IS DISTINCT FROM $6)`,
    [
      taskId,
      ownerId,
      verification.status,
      JSON.stringify(verification.evidence),
      new Date(verification.checkedAt),
      verification.reason,
    ],
  );
  return updated.rowCount ?? 0;
}

export async function verificationFor(pool: Pool, taskId: string, ownerId: string) {
  const row = (
    await pool.query<VerificationColumns>(
      `SELECT verification_status, verification_evidence, verification_checked_at, verification_reason
       FROM tasks WHERE id=$1 AND owner_id=$2`,
      [taskId, ownerId],
    )
  ).rows[0];
  return row ? toTaskVerification(row) : null;
}
