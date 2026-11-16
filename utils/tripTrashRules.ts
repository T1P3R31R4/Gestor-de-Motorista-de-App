/** Lixeira conservadora. Não inferir recuperação de descartes antigos (sem metadados). */
export const TRASH_RETENTION_DAYS = 7;
export type RecoverableTripState = 'pending_review' | 'completed';

export function trashEligibility(state: string, kind: string, carFunction: string | null,
  linkedRideCount: number, captureMode: string): string | null {
  if (kind !== 'trip') return 'Turnos de trabalho não podem ser descartados neste histórico.';
  if (linkedRideCount > 0) return 'Há receitas vinculadas a esta viagem. Revise os lançamentos antes de descartá-la.';
  if (state === 'recording' && captureMode !== 'automatic') return 'Finalize a viagem manual antes de descartá-la.';
  if (state !== 'recording' && state !== 'pending_review' && state !== 'completed') {
    return 'Esta viagem não pode ser descartada no estado atual.';
  }
  if (state === 'completed' && carFunction === 'trabalho') {
    return 'Viagens profissionais concluídas exigem revisão de receitas, despesas e turnos vinculados.';
  }
  return null;
}

export function trashPeriod(nowMs: number, days = TRASH_RETENTION_DAYS) {
  if (!Number.isFinite(nowMs) || !Number.isInteger(days) || days < 1 || days > 30) {
    throw new Error('Prazo de lixeira inválido.');
  }
  return { deletedAt: new Date(nowMs).toISOString(), expiresAt: new Date(nowMs + days * 86400000).toISOString() };
}

export function daysUntilPurge(expiresAt: string | null, nowMs: number): number | null {
  if (!expiresAt) return null;
  const parsed = Date.parse(expiresAt);
  if (!Number.isFinite(parsed)) return null;
  return Math.max(0, Math.ceil((parsed - nowMs) / 86400000));
}

export function restorationState(saved: string | null): RecoverableTripState | null {
  return saved === 'completed' || saved === 'pending_review' ? saved : null;
}
