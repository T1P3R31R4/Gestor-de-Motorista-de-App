import type { TripRetentionPreview } from '@/database/tripRetention';

/** A ação destrutiva só fica disponível após uma prévia válida com itens vencidos. */
export function canPurgeTripLocation(preview: TripRetentionPreview | null, busy = false): boolean {
  if (busy || !preview) return false;
  return (Number.isFinite(preview.rawDue) && preview.rawDue > 0) ||
    (Number.isFinite(preview.routeDue) && preview.routeDue > 0);
}

export function formatRetentionCount(value: number | null | undefined): string {
  return value == null || !Number.isFinite(value) || value < 0 ? '—' : Math.trunc(value).toLocaleString('pt-BR');
}
