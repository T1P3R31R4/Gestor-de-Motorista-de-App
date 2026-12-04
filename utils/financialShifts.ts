export interface FinancialShiftRow {
  id: number;
  date: string;
  activity: string | null;
  kind: string;
  distance: number | null;
  platform: string | null;
  amount: number;
  quantity: number;
}

export interface ShiftSummary {
  id: number;
  date: string;
  activity: string | null;
  amount: number;
  kind: string;
  platforms: string | null;
  details: string;
}

const decimal = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });
const currency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const quantityLabel = (value: number) => value === 1 ? '1 viagem' : `${value} viagens`;

export function summarizeFinancialShifts(rows: FinancialShiftRow[]): ShiftSummary[] {
  const byShift = new Map<number, FinancialShiftRow[]>();
  for (const row of rows) {
    const group = byShift.get(row.id);
    if (group) group.push(row);
    else byShift.set(row.id, [row]);
  }

  return Array.from(byShift.values(), (group) => {
    const { id, date, activity, kind, distance } = group[0];
    const entries = group.filter(row => row.platform !== null);
    const quantity = entries.reduce((total, row) => total + row.quantity, 0);
    const km = distance === null ? 'Km não informado' : `${decimal.format(distance)} km`;
    const details = [`${km} • ${quantityLabel(quantity)}`];
    for (const row of entries) {
      details.push(`${row.platform} • ${quantityLabel(row.quantity)} • ${currency.format(row.amount)}`);
    }
    return {
      id, date, activity, kind,
      amount: entries.reduce((total, row) => total + row.amount, 0),
      platforms: entries.map(row => row.platform).join(', ') || null,
      details: details.join('\n'),
    };
  });
}
