import { normalizeFuelCode } from '../constants/maintenancePlans';

export const energyUnits = { Gasolina: 'L', Etanol: 'L', Diesel: 'L', GNV: 'm³', Eletricidade: 'kWh' } as const;
export type Energy = keyof typeof energyUnits;
export function energyChoices(fuel?: string | null): Energy[] {
  switch (normalizeFuelCode(fuel)) {
    case 'eletrico': return ['Eletricidade'];
    case 'diesel': return ['Diesel'];
    case 'gasolina': return ['Gasolina'];
    case 'alcool': return ['Etanol'];
    case 'gnv': return ['GNV', 'Gasolina', 'Etanol'];
    case 'hibrido': return ['Gasolina', 'Etanol', 'Eletricidade'];
    default: return ['Gasolina', 'Etanol'];
  }
}
export function consumptionUnit(fuel?: string | null) {
  const primary = energyChoices(fuel)[0];
  return primary === 'Eletricidade' ? 'kWh/100 km' : 'km/' + energyUnits[primary];
}
export interface EnergyRow {
  source: Energy | null;
  quantity: number;
  total_paid: number | null;
  current_km: number;
  is_full_tank: number;
}

// Rows arrive in odometer order. Consumption requires consecutive full fills
// with a consistent fuel; a change starts a fresh measurement interval.
export function energyEstimate(history: EnergyRow[], fuel: string | null, estimated: number) {
  // fuel_logs registra litros. Um veículo exclusivamente a gasolina, diesel
  // ou etanol permite interpretar a unidade mesmo nos lançamentos anteriores à S1.
  const choices = energyChoices(fuel);
  const single = choices.length === 1 && energyUnits[choices[0]] === 'L' ? choices[0] : null;
  const rows = single ? history.map(row => row.source === null ? { ...row, source: single } : row) : history;
  const latest = rows[rows.length - 1];
  const electric = normalizeFuelCode(fuel) === 'eletrico';
  const sources = new Set(rows.map(row => row.source));
  let start: number | null = null;
  let volume = 0, measuredVolume = 0, distance = 0;
  for (const row of rows) {
    if (row.source !== latest.source || row.source === 'Eletricidade') {
      start = null;
      volume = 0;
      continue;
    }
    if (start !== null) volume += row.quantity;
    if (row.is_full_tank) {
      if (start !== null && row.current_km > start && volume > 0) {
        distance += row.current_km - start;
        measuredVolume += volume;
      }
      start = row.current_km;
      volume = 0;
    }
  }
  const measured = measuredVolume > 0 ? distance / measuredVolume : 0;
  const consumption = measured || estimated;
  let price: number | null = null;
  let partialPrice = false;
  if (electric) {
    const charges = rows.filter(row => row.source === 'Eletricidade');
    const priced = charges.filter(row => row.total_paid !== null && row.quantity > 0);
    partialPrice = priced.length < charges.length;
    const total = priced.reduce((sum, row) => sum + (row.total_paid ?? 0), 0);
    if (priced.length && (total > 0 || !partialPrice)) {
      price = total / priced.reduce((sum, row) => sum + row.quantity, 0);
    }
  } else if (latest && latest.total_paid !== null && latest.quantity > 0 && latest.source) {
    price = latest.total_paid / latest.quantity;
  }
  const mixed = (sources.has('Eletricidade') && !electric) ||
    (normalizeFuelCode(fuel) === 'gnv' && (latest?.source !== 'GNV' || sources.size > 1));
  const cost = mixed || price === null || !Number.isFinite(consumption) || consumption <= 0 ? null :
    electric ? price * consumption / 100 : price / consumption;
  return { measured: electric || mixed ? 0 : measured, price, cost, partialPrice };
}
