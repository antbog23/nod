import type { TaskVerification } from '../shared/task-outcome.ts';
import { runVerification } from '../ports/task-verifier.ts';
import type { VerifierSelection, VerificationContract } from '../ports/task-verifier.ts';
import { recordVerification } from './task-verification.ts';

export interface VerifiableTaskRow {
  id: string;
  title: string;
  done_when: string;
  result: string;
  state: string;
}

export type TaskQuery = (sql: string, params: unknown[]) => Promise<{ rows: VerifiableTaskRow[] }>;

export type ContractFor = (task: VerifiableTaskRow) => VerificationContract | null;

export function createVerifyTask(options: {
  query: TaskQuery;
  ownerId: string;
  selection: VerifierSelection;
  contractFor: ContractFor;
}) {
  const { query, ownerId, selection, contractFor } = options;

  async function verifyTask(taskId: string): Promise<void> {
    try {
      const task = (
        await query('SELECT id,title,done_when,result,state FROM tasks WHERE id=$1 AND owner_id=$2', [
          taskId,
          ownerId,
        ])
      ).rows[0];
      if (!task || task.state !== 'done') return;
      const contract = contractFor(task);
      if (!contract) {
        await writeVerification(taskId, {
          status: 'unverified',
          evidence: [],
          checkedAt: new Date().toISOString(),
          reason: 'No verification contract exists for this task',
        });
        return;
      }
      const verification = await runVerification(selection, contract);
      await writeVerification(taskId, verification);
    } catch (error) {
      const cause = error instanceof Error ? error.message : String(error);
      await writeVerification(taskId, {
        status: 'unverified',
        evidence: [],
        checkedAt: new Date().toISOString(),
        reason: `Verification did not run: ${cause}`,
      });
    }
  }

  async function writeVerification(taskId: string, verification: TaskVerification) {
    await query(
      `UPDATE tasks SET verification_status=$3, verification_evidence=$4::jsonb,
       verification_checked_at=$5, verification_reason=$6, updated_at=now()
       WHERE id=$1 AND owner_id=$2 AND state='done'`,
      [
        taskId,
        ownerId,
        verification.status,
        JSON.stringify(verification.evidence),
        verification.checkedAt,
        verification.reason,
      ],
    );
  }

  return verifyTask;
}

export function createRecordingQuery(
  rows: Map<string, VerifiableTaskRow>,
  writes: { taskId: string; status: string }[],
): TaskQuery {
  return async (sql, params) => {
    if (sql.startsWith('UPDATE')) {
      writes.push({ taskId: String(params[0]), status: String(params[2]) });
      return { rows: [] };
    }
    const task = rows.get(String(params[0]));
    return { rows: task ? [task] : [] };
  };
}
