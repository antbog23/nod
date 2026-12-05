import type { Pool } from 'pg';

export interface MemoryBundle {
  version: 1;
  exportedAt: string;
  tables: Record<string, Record<string, unknown>[]>;
}

export interface SignedMemoryBundle {
  bundle: MemoryBundle;
  signature: string;
}

function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  if (value && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`);
    return `{${entries.join(',')}}`;
  }
  return JSON.stringify(value);
}

/**
 * The user owns their agent's memory, forever. A bundle is the ledger slice
 * plus every memory table, signed so a tampered import is refused rather
 * than silently merged. Export includes everything; imports are all-or-
 * nothing on the signature check.
 */
export async function exportMemoryBundle(
  pool: Pool,
  ownerId: string,
  tables: string[],
  sign: (payload: string) => string,
): Promise<SignedMemoryBundle> {
  const bundle: MemoryBundle = { version: 1, exportedAt: new Date().toISOString(), tables: {} };
  for (const table of tables) {
    const result = await pool.query(`SELECT * FROM ${table} WHERE owner_id=$1`, [ownerId]);
    bundle.tables[table] = result.rows as Record<string, unknown>[];
  }
  return { bundle, signature: sign(canonicalJson(bundle)) };
}

export function verifyMemoryBundle(
  signed: SignedMemoryBundle,
  sign: (payload: string) => string,
): MemoryBundle {
  if (signed.bundle?.version !== 1) {
    throw new Error('The memory bundle version is not supported');
  }
  const expected = sign(canonicalJson(signed.bundle));
  if (expected !== signed.signature) {
    throw new Error('The memory bundle signature check failed; the bundle was refused');
  }
  return signed.bundle;
}

/**
 * Restore returns the rows per table inside a caller-owned transaction so
 * the caller controls ids, conflicts and commit; nothing is written
 * implicitly. A failed signature throws before any row is returned.
 */
export async function restoreMemoryBundle(
  signed: SignedMemoryBundle,
  ownerId: string,
  sign: (payload: string) => string,
  insert: (table: string, rows: Record<string, unknown>[], targetOwnerId: string) => Promise<void>,
): Promise<void> {
  const bundle = verifyMemoryBundle(signed, sign);
  for (const [table, rows] of Object.entries(bundle.tables)) {
    if (rows.length > 0) await insert(table, rows, ownerId);
  }
}
