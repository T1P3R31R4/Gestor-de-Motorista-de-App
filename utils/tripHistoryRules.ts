/** Apresentação do histórico sem efeitos colaterais no GPS ou SQLite. */
import type { LifecycleState } from './trackingSession';

export function tripStatusLabel(state: LifecycleState): string {
  switch (state) {
    case 'recording': return 'Em andamento';
    case 'pending_review': return 'Pendente';
    case 'completed': return 'Concluído';
    case 'discarded': return 'Descartado';
  }
}

export function tripDurationMinutes(startIso: string, endIso: string | null): number | null {
  if (!endIso) return null;
  const start = Date.parse(startIso);
  const end = Date.parse(endIso);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return null;
  return Math.round((end - start) / 60000);
}

export function odometerDelta(startKm: number, endKm: number | null): number | null {
  if (endKm == null || !Number.isFinite(startKm) || !Number.isFinite(endKm) || endKm < startKm) return null;
  return endKm - startKm;
}

/** 1 = ao menos um ponto GPS válido encontrado na consulta leve do histórico. */
export function hasUsableTripRoute(flag: number | null | undefined): boolean {
  return flag === 1;
}
