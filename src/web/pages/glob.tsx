import type { GlobState } from '../../shared/glob-state';
import './glob.css';

const LABELS: Record<GlobState, string> = {
  idle: 'idle',
  working: 'working',
  needs_you: 'needs your input',
  verified: 'verified with evidence',
  unverified: 'done, but unconfirmed',
  failed: 'failed verification',
  stuck: 'stuck',
  asleep: 'quiet hours',
};

/**
 * The Glob is pure rendering. Every state it can show comes from globState(),
 * which cannot produce verified without recorded evidence. It has no
 * independent idea of success and no way to lie.
 */
export function Glob({ state, title }: { state: GlobState; title?: string }) {
  return (
    <span
      className={`glob glob-${state}`}
      role="img"
      aria-label={`${LABELS[state]}${title ? `: ${title}` : ''}`}
      title={LABELS[state]}
    >
      <span className="glob-core" aria-hidden="true" />
      <span className="glob-ring" aria-hidden="true" />
    </span>
  );
}

/**
 * Fold a task list into one Glob state for a header orb. Worst-first:
 * attention beats failure beats work beats honesty beats calm.
 */
export function summaryGlobState(states: GlobState[]): GlobState {
  const order: GlobState[] = [
    'needs_you',
    'failed',
    'stuck',
    'working',
    'unverified',
    'verified',
    'asleep',
    'idle',
  ];
  for (const candidate of order) {
    if (states.includes(candidate)) return candidate;
  }
  return 'idle';
}
