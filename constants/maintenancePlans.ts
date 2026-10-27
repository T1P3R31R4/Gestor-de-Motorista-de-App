export type TipoVeiculoFipe = 'carros' | 'motos' | 'caminhoes';
export type FuncaoVeiculo = 'trabalho' | 'passeio';
export type MaintenanceKind = 'combustao' | 'eletrico' | 'hibrido' | 'moto' | 'caminhao';

export interface MaintenancePlanItem {
  code: string;
  title: string;
  intervalKm: number;
  intervalDays: number;
}

const COMBUSTAO: MaintenancePlanItem[] = [
  { code: 'oil', title: 'Troca de Óleo e Filtro', intervalKm: 10000, intervalDays: 180 },
  { code: 'tires', title: 'Rodízio de Pneus', intervalKm: 10000, intervalDays: 180 },
  { code: 'belt', title: 'Correia Dentada', intervalKm: 50000, intervalDays: 0 },
  { code: 'air_filter', title: 'Filtro de Ar', intervalKm: 15000, intervalDays: 365 },
  { code: 'cabin_filter', title: 'Filtro de Cabine', intervalKm: 15000, intervalDays: 365 },
  { code: 'brake_fluid', title: 'Fluido de Freio', intervalKm: 40000, intervalDays: 730 },
];

const ELETRICO: MaintenancePlanItem[] = [
  { code: 'tires', title: 'Rodízio de Pneus', intervalKm: 10000, intervalDays: 180 },
  { code: 'cabin_filter', title: 'Filtro de Cabine', intervalKm: 15000, intervalDays: 365 },
  { code: 'brake_fluid', title: 'Fluido de Freio', intervalKm: 40000, intervalDays: 730 },
  { code: 'brakes', title: 'Pastilhas e Discos', intervalKm: 40000, intervalDays: 365 },
  { code: 'battery_coolant', title: 'Refrigeração da Bateria', intervalKm: 40000, intervalDays: 730 },
];

const HIBRIDO: MaintenancePlanItem[] = [
  { code: 'oil', title: 'Troca de Óleo e Filtro', intervalKm: 10000, intervalDays: 180 },
  { code: 'tires', title: 'Rodízio de Pneus', intervalKm: 10000, intervalDays: 180 },
  { code: 'cabin_filter', title: 'Filtro de Cabine', intervalKm: 15000, intervalDays: 365 },
  { code: 'brake_fluid', title: 'Fluido de Freio', intervalKm: 40000, intervalDays: 730 },
  { code: 'battery_coolant', title: 'Refrigeração da Bateria', intervalKm: 40000, intervalDays: 730 },
];

const MOTO: MaintenancePlanItem[] = [
  { code: 'oil', title: 'Óleo do Motor', intervalKm: 3000, intervalDays: 180 },
  { code: 'tires', title: 'Pneus', intervalKm: 8000, intervalDays: 365 },
  { code: 'transmission_kit', title: 'Kit Relação/Transmissão', intervalKm: 15000, intervalDays: 365 },
  { code: 'spark', title: 'Velas de Ignição', intervalKm: 10000, intervalDays: 365 },
];

const CAMINHAO: MaintenancePlanItem[] = [
  { code: 'oil', title: 'Óleo e Filtros', intervalKm: 15000, intervalDays: 180 },
  { code: 'tires', title: 'Rodízio / Recapagem de Pneus', intervalKm: 20000, intervalDays: 180 },
  { code: 'air_filter', title: 'Filtro de Ar', intervalKm: 20000, intervalDays: 365 },
  { code: 'diesel_filter', title: 'Filtro de Diesel', intervalKm: 15000, intervalDays: 180 },
  { code: 'coolant', title: 'Líquido de Arrefecimento', intervalKm: 40000, intervalDays: 730 },
];

export function normalizeFuelCode(fuel: string | null | undefined): string {
  const raw = (fuel ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (raw.includes('eletr')) return 'eletrico';
  if (raw.includes('hibr')) return 'hibrido';
  if (raw.includes('diesel')) return 'diesel';
  if (raw.includes('gnv') || raw.includes('gas natural')) return 'gnv';
  if (raw.includes('alcool') || raw.includes('etanol')) return 'alcool';
  if (raw.includes('flex')) return 'flex';
  if (raw.includes('gasolina')) return 'gasolina';
  return raw || 'flex';
}

export function resolveMaintenanceKind(
  vehicleType: string | null | undefined,
  fuel: string | null | undefined
): MaintenanceKind {
  if (vehicleType === 'motos') return 'moto';
  if (vehicleType === 'caminhoes') return 'caminhao';
  const fuelCode = normalizeFuelCode(fuel);
  if (fuelCode === 'eletrico') return 'eletrico';
  if (fuelCode === 'hibrido') return 'hibrido';
  return 'combustao';
}

export function getMaintenancePlan(
  vehicleType: string | null | undefined,
  fuel: string | null | undefined
): MaintenancePlanItem[] {
  const kind = resolveMaintenanceKind(vehicleType, fuel);
  switch (kind) {
    case 'eletrico':
      return ELETRICO;
    case 'hibrido':
      return HIBRIDO;
    case 'moto':
      return MOTO;
    case 'caminhao':
      return CAMINHAO;
    default:
      return COMBUSTAO;
  }
}

export function inferItemCodeFromTitle(title: string): string {
  const normalized = title.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (normalized.includes('oleo')) return 'oil';
  if (normalized.includes('pneu')) return 'tires';
  if (normalized.includes('correia')) return 'belt';
  if (normalized.includes('relacao') || normalized.includes('transmiss')) return 'transmission_kit';
  if (normalized.includes('vela')) return 'spark';
  if (normalized.includes('cabine')) return 'cabin_filter';
  if (normalized.includes('diesel')) return 'diesel_filter';
  if (normalized.includes('filtro de ar') || normalized.includes('filtro ar')) return 'air_filter';
  if (normalized.includes('freio') && normalized.includes('fluido')) return 'brake_fluid';
  if (normalized.includes('pastilha') || normalized.includes('disco')) return 'brakes';
  if (normalized.includes('bateria')) return 'battery_coolant';
  if (normalized.includes('arrefec') || normalized.includes('radiador')) return 'coolant';
  return normalized.replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'custom';
}
