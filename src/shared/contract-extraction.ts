import type { EvidenceKind } from './task-outcome.ts';
import type { VerificationContract } from '../ports/task-verifier.ts';

export interface ContractSource {
  taskId: string;
  brief: string;
  doneWhen: string;
  result: string;
}

const APP_RULES: { app: string; kind: EvidenceKind; pattern: RegExp }[] = [
  { app: 'gmail', kind: 'message_record', pattern: /\b(gmail|email|e-mail|mail)\b/i },
  {
    app: 'calendar',
    kind: 'app_record',
    pattern: /\b(calendar|meeting|event|reschedul\w*|appointment)\b/i,
  },
];

const REF_PATTERNS: RegExp[] = [
  /\b(?:id|ref|message[_ -]?id|event[_ -]?id)\s*[:=]\s*([A-Za-z0-9_-]{4,})/i,
  /\b([A-Za-z0-9_-]{6,})\b(?=\s*(?:\)|\]|}|,|$))/,
];

/**
 * Derive a verification contract from the task's own words. Returns null when
 * the claim is not machine-checkable: un-checkable tasks stay honestly
 * unverified; a wrong contract is worse than no contract.
 *
 * Evidence is the recorded ref: the id the working agent wrote into its result
 * when it acted in the app. No recorded ref means the agent never touched a
 * re-readable record, so there is nothing to verify.
 */
export function contractForTask(source: ContractSource): VerificationContract | null {
  const claim = `${source.doneWhen} ${source.result}`.trim();
  if (!claim) return null;
  for (const rule of APP_RULES) {
    if (!rule.pattern.test(source.doneWhen) && !rule.pattern.test(source.result)) continue;
    const ref = firstRef(source.result) ?? firstRef(source.doneWhen);
    if (ref === null) continue;
    return {
      taskId: source.taskId,
      claimedOutcome: source.result || source.doneWhen,
      expectedEvidence: [rule.kind],
      app: rule.app,
      expectedRef: ref,
    };
  }
  return null;
}

function firstRef(text: string): string | null {
  for (const pattern of REF_PATTERNS) {
    const match = text.match(pattern);
    if (match && isRefLike(match[1])) return match[1];
  }
  return null;
}

function isRefLike(value: string): boolean {
  return /^[\w.-]{6,}$/.test(value) && !/^[A-Z][a-z]+$/.test(value);
}
