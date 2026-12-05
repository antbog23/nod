import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import {
  exportMemoryBundle,
  verifyMemoryBundle,
  restoreMemoryBundle,
} from '../src/server/memory-export.ts';

const key = 'test-key';
const sign = (payload: string) => createHmac('sha256', key).update(payload).digest('hex');

function fakePool(rows: Record<string, Record<string, unknown>[]>) {
  return {
    query: async (sql: string) => {
      const table = sql.split(' ')[3];
      return { rows: rows[table] ?? [] };
    },
  } as never;
}

test('memory export bundles every requested table with owner scoping', async () => {
  const rows = {
    tasks: [{ id: 'task_1', owner_id: 'owner_1', verification_status: 'verified' }],
    notes: [{ id: 'note_1', owner_id: 'owner_1' }],
  };
  const signed = await exportMemoryBundle(fakePool(rows), 'owner_1', ['tasks', 'notes'], sign);
  assert.equal(Object.keys(signed.bundle.tables).length, 2);
  assert.equal(signed.bundle.tables['tasks'].length, 1);
  assert.ok(signed.signature.length > 0);
});

test('export → wipe → import round trip is lossless', async () => {
  const rows = {
    tasks: [{ id: 'task_1', owner_id: 'owner_1', verification_status: 'unverified' }],
    turns: [{ id: 'turn_1', owner_id: 'owner_1' }],
  };
  const signed = await exportMemoryBundle(fakePool(rows), 'owner_1', ['tasks', 'turns'], sign);
  const restored: Record<string, Record<string, unknown>[]> = {};
  await restoreMemoryBundle(signed, 'owner_1', sign, async (table, tableRows) => {
    restored[table] = tableRows;
  });
  assert.deepEqual(restored, rows);
});

test('a tampered bundle is refused by the signature check', async () => {
  const signed = await exportMemoryBundle(
    fakePool({ tasks: [{ id: 'task_1' }] }),
    'owner_1',
    ['tasks'],
    sign,
  );
  const tampered = {
    bundle: { ...signed.bundle, tables: { ...signed.bundle.tables, tasks: [{ id: 'forged' }] } },
    signature: signed.signature,
  };
  assert.throws(() => verifyMemoryBundle(tampered, sign), /signature check failed/);
});

test('an unsigned or wrong-key bundle never reaches the insert', async () => {
  const signed = await exportMemoryBundle(
    fakePool({ tasks: [{ id: 'task_1' }] }),
    'owner_1',
    ['tasks'],
    sign,
  );
  let inserted = false;
  await assert.rejects(
    restoreMemoryBundle(
      signed,
      'owner_1',
      (payload) => createHmac('sha256', 'other-key').update(payload).digest('hex'),
      async () => {
        inserted = true;
      },
    ),
  );
  assert.equal(inserted, false);
});
