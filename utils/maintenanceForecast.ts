export type MaintenanceForecastStatus = 'ok' | 'warning' | 'overdue';

export interface MaintenanceForecastInput {
  lastKm: number;
  intervalKm: number;
  kmAtual: number;
  lastDate?: string | null;
  intervalDays?: number;
  today?: Date;
  estimatedKmPerDay?: number;
  warningKm?: number;
  warningDays?: number;
}

export interface MaintenanceForecast {
  nextKm: number | null;
  remainingKm: number | null;
  nextDate: string | null;
  remainingDays: number | null;
  progressPct: number;
  status: MaintenanceForecastStatus;
}

const MS_PER_DAY = 86400000;

function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function addDays(date: Date, days: number): Date {
  const copy = new Date(date);
  copy.setDate(copy.getDate() + days);
  return copy;
}

function toIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = `${date.getMonth() + 1}`.padStart(2, '0');
  const d = `${date.getDate()}`.padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  const isoDay = value.slice(0, 10);
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDay);
  if (!match) {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : startOfDay(parsed);
  }
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

/** Quando o usuário não lembra a última troca, agenda o aviso em ~warnInKm. */
export function lastKmForUnknownHistory(kmAtual: number, intervalKm: number, warnInKm = 1000): number {
  if (!Number.isFinite(kmAtual) || kmAtual <= 0) return 0;
  if (!Number.isFinite(intervalKm) || intervalKm <= 0) return kmAtual;
  return Math.max(0, kmAtual + warnInKm - intervalKm);
}

export function computeMaintenanceForecast(input: MaintenanceForecastInput): MaintenanceForecast {
  const intervalKm = Number.isFinite(input.intervalKm) ? Math.max(0, input.intervalKm) : 0;
  const lastKm = Number.isFinite(input.lastKm) ? input.lastKm : 0;
  const kmAtual = Number.isFinite(input.kmAtual) ? input.kmAtual : 0;
  const intervalDays = Number.isFinite(input.intervalDays) ? Math.max(0, input.intervalDays ?? 0) : 0;
  const warningKm = input.warningKm ?? 1000;
  const warningDays = input.warningDays ?? 15;
  const today = startOfDay(input.today ?? new Date());
  const estimatedKmPerDay =
    input.estimatedKmPerDay && input.estimatedKmPerDay > 0 ? input.estimatedKmPerDay : 40;

  const nextKm = intervalKm > 0 ? lastKm + intervalKm : null;
  const remainingKm = nextKm == null ? null : nextKm - kmAtual;

  let nextDate: Date | null = null;
  const lastDate = parseDate(input.lastDate ?? null);
  if (lastDate && intervalDays > 0) {
    nextDate = addDays(lastDate, intervalDays);
  } else if (remainingKm != null) {
    const daysFromKm = Math.ceil(remainingKm / estimatedKmPerDay);
    nextDate = addDays(today, daysFromKm);
  } else if (intervalDays > 0) {
    nextDate = addDays(today, intervalDays);
  }

  const remainingDays = nextDate ? Math.ceil((startOfDay(nextDate).getTime() - today.getTime()) / MS_PER_DAY) : null;

  let progressPct = 0;
  if (intervalKm > 0) {
    progressPct = ((kmAtual - lastKm) / intervalKm) * 100;
  } else if (intervalDays > 0 && lastDate && remainingDays != null) {
    progressPct = ((intervalDays - remainingDays) / intervalDays) * 100;
  }
  progressPct = Math.min(100, Math.max(0, progressPct));

  const overdueByKm = remainingKm != null && remainingKm <= 0;
  const overdueByDays = remainingDays != null && remainingDays <= 0 && (intervalDays > 0 || remainingKm != null);
  const warningByKm = remainingKm != null && remainingKm > 0 && remainingKm < warningKm;
  const warningByDays = remainingDays != null && remainingDays > 0 && remainingDays < warningDays;

  let status: MaintenanceForecastStatus = 'ok';
  if (overdueByKm || overdueByDays) status = 'overdue';
  else if (warningByKm || warningByDays) status = 'warning';

  return {
    nextKm,
    remainingKm,
    nextDate: nextDate ? toIsoDate(nextDate) : null,
    remainingDays,
    progressPct,
    status,
  };
}
