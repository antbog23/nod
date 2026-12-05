import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { TaskVerification } from '../src/shared/task-outcome.ts';
import { renderOutcome, mergeVerifications } from '../src/shared/task-outcome.ts';
import { runVerification, NoVerifierForAppError } from '../src/ports/task-verifier.ts';
import { StubAppRecordVerifier } from '../src/providers/task-verifier/stub-app-record.ts';
import { createVerifyTask } from '../src/server/verify-task.ts';
import type { VerifiableTaskRow, TaskQuery } from '../src/server/verify-task.ts';

function createRecordingQuery(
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

const evidence = (summary: string) => [
  {
    kind: 'app_record' as const,
    app: 'calendar',
    ref: 'evt_1',
    observedAt: '2026-11-30T09:00:00Z',
    summary,
  },
];
const verified: TaskVerification = {
  status: 'verified',
  evidence: evidence('Event moved: Thu 15:00'),
  checkedAt: '2026-11-30T09:00:00Z',
  reason: 'Re-read record evt_1',
};
const unverified: TaskVerification = {
  status: 'unverified',
  evidence: [],
  checkedAt: '2026-11-30T09:00:00Z',
  reason: 'the shop exposes no confirmation',
};
const failed: TaskVerification = {
  status: 'failed',
  evidence: [],
  checkedAt: '2026-11-30T09:00:00Z',
  reason: 'Record evt_1 is absent in app calendar',
};

const contract = {
  taskId: 'task_1',
  claimedOutcome: 'Calendar event moved to Thursday',
  expectedEvidence: ['app_record' as const],
  app: 'calendar',
  expectedRef: 'evt_1',
};

test('verified with evidence renders the checked line', () => {
  assert.equal(
    renderOutcome(verified),
    'Checked: Event moved: Thu 15:00 (calendar, 2026-11-30T09:00:00Z)',
  );
});

test('unverified never renders as checked', () => {
  assert.equal(
    renderOutcome(unverified),
    'Done, but unconfirmed: the shop exposes no confirmation',
  );
});

test('a verifier cannot claim verified without evidence', async () => {
  const lying = {
    app: 'calendar',
    supports: () => true,
    verify: async () => ({ outcome: 'verified' as const, evidence: [], reason: 'trust me' }),
  };
  const result = await runVerification(() => lying, contract);
  assert.equal(result.status, 'unverified');
  assert.match(result.reason, /without recording evidence/);
});

test('failed verification renders failed even when the task claimed done', () => {
  assert.equal(renderOutcome(failed), 'Failed: Record evt_1 is absent in app calendar');
});

test('stub verifier: present record verifies, absent record fails', async () => {
  const records = new Map([['evt_1', { summary: 'Event moved: Thu 15:00' }]]);
  const ok = await runVerification(() => new StubAppRecordVerifier('calendar', records), contract);
  assert.equal(ok.status, 'verified');
  const missing = await runVerification(
    () => new StubAppRecordVerifier('calendar', new Map()),
    contract,
  );
  assert.equal(missing.status, 'failed');
});

test('no verifier registered rejects; crashes degrade to unverified with the cause kept', async () => {
  await assert.rejects(
    runVerification(() => null, contract),
    NoVerifierForAppError,
  );
  const exploding = {
    app: 'calendar',
    supports: () => true,
    verify: () => {
      throw new Error('connection refused by provider at 10.0.0.4:5432');
    },
  };
  const result = await runVerification(() => exploding as never, contract);
  assert.equal(result.status, 'unverified');
  assert.match(result.reason, /connection refused by provider/);
});

test('renderOutcome never shows bare success text for unverified or failed', () => {
  assert.ok(renderOutcome(unverified).startsWith('Done, but unconfirmed'));
  assert.ok(renderOutcome(failed).startsWith('Failed'));
});

test('merge preserves the time a task was previously verified', () => {
  const merged = mergeVerifications(verified, failed);
  assert.equal(merged.status, 'failed');
  assert.match(merged.reason, /previously verified at 2026-11-30/);
});

test('verify-task service: a closed done task with a contract becomes verified in the ledger', async () => {
  const rows = new Map<string, VerifiableTaskRow>([
    [
      'task_1',
      {
        id: 'task_1',
        title: 'Move the meeting',
        done_when: 'Event moved to Thursday',
        result: 'Event moved: Thu 15:00',
        state: 'done',
      },
    ],
  ]);
  const writes: { taskId: string; status: string }[] = [];
  const verifyTask = createVerifyTask({
    query: createRecordingQuery(rows, writes),
    ownerId: 'owner_1',
    selection: () =>
      new StubAppRecordVerifier(
        'calendar',
        new Map([['evt_1', { summary: 'Event moved: Thu 15:00' }]]),
      ),
    contractFor: (task) => ({ ...contract, claimedOutcome: task.result }),
  });
  await verifyTask('task_1');
  assert.equal(writes.at(-1)?.status, 'verified');
});

test('verify-task service: no contract leaves the task honestly unverified', async () => {
  const rows = new Map<string, VerifiableTaskRow>([
    [
      'task_1',
      {
        id: 'task_1',
        title: 'Move the meeting',
        done_when: 'Event moved',
        result: 'Moved',
        state: 'done',
      },
    ],
  ]);
  const writes: { taskId: string; status: string }[] = [];
  const verifyTask = createVerifyTask({
    query: createRecordingQuery(rows, writes),
    ownerId: 'owner_1',
    selection: () => null,
    contractFor: () => null,
  });
  await verifyTask('task_1');
  assert.equal(writes.at(-1)?.status, 'unverified');
  assert.match(String(writes.length), /1/);
});

test('verify-task service: an open or missing task writes nothing', async () => {
  const rows = new Map<string, VerifiableTaskRow>([
    ['task_2', { id: 'task_2', title: 'Open work', done_when: 'Later', result: '', state: 'open' }],
  ]);
  const writes: { taskId: string; status: string }[] = [];
  const verifyTask = createVerifyTask({
    query: createRecordingQuery(rows, writes),
    ownerId: 'owner_1',
    selection: () => null,
    contractFor: () => null,
  });
  await verifyTask('task_2');
  await verifyTask('task_missing');
  assert.equal(writes.length, 0);
});
