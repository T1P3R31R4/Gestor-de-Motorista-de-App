/**
 * Contratos puros da sessão. Não interagem com Expo, GPS ou SQLite.
 * Mantê-los isolados permite testar transições antes de abrir o Android.
 */
export type CaptureMode = 'manual' | 'automatic' | 'legacy';
export type SessionKind = 'trip' | 'work_shift';
export type LifecycleState = 'recording' | 'pending_review' | 'completed' | 'discarded';
export type LegacyStatus = 'pending' | 'completed' | 'discarded';

export interface SessionIdentity {
  capture_mode: CaptureMode;
  session_kind: SessionKind;
  lifecycle_state: LifecycleState;
  end_time: string | null;
}

export function canResumeManually(session: SessionIdentity | null, kind: SessionKind): boolean {
  return session !== null &&
    session.capture_mode === 'manual' &&
    session.session_kind === kind &&
    session.lifecycle_state === 'recording' &&
    session.end_time === null;
}

export function lifecycleForStatusChange(
  status: LegacyStatus,
  endedNow: boolean
): LifecycleState {
  if (status === 'discarded') return 'discarded';
  if (status === 'completed') return 'completed';
  return endedNow ? 'pending_review' : 'recording';
}
