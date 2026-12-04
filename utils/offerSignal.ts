// Saldo operacional após energia e provisão por km do veículo, antes de impostos.
export type OfferCostSource = 'referencia' | 'consumo_estimado' | 'consumo_medido';
export type OfferCost = { perKm: number; source: OfferCostSource };

function nonnegative(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

export function offerCost(historyCost: number | null, measuredConsumption: number,
  initialEnergy: number | null, reserve: number): OfferCost | null {
  if (!nonnegative(reserve)) return null;
  if (nonnegative(historyCost)) {
    return { perKm: historyCost + reserve, source: measuredConsumption > 0 ? 'consumo_medido' : 'consumo_estimado' };
  }
  return nonnegative(initialEnergy) && initialEnergy > 0
    ? { perKm: initialEnergy + reserve, source: 'referencia' } : null;
}

export interface RideOffer {
  fare: number;
  pickupKm: number;
  pickupMin: number;
  tripKm: number;
  tripMin: number;
}

export function evaluateOffer(openWorkShiftId: number | null, offer: Partial<RideOffer>, cost: OfferCost | null, targetPerHour: number | null) {
  if (openWorkShiftId == null || !Number.isSafeInteger(openWorkShiftId) || openWorkShiftId <= 0) {
    return { signal: 'inativo' } as const;
  }
  const { fare, pickupKm, pickupMin, tripKm, tripMin } = offer;
  if (!nonnegative(fare) || fare === 0 || !nonnegative(pickupKm) || !nonnegative(pickupMin) ||
      !nonnegative(tripKm) || tripKm === 0 || !nonnegative(tripMin) || tripMin === 0 ||
      !cost || !nonnegative(cost.perKm) || !nonnegative(targetPerHour) || targetPerHour < 0.01) {
    return { signal: 'insuficiente' } as const;
  }
  const distance = pickupKm + tripKm;
  const minutes = pickupMin + tripMin;
  const costCents = Math.round(distance * cost.perKm * 100);
  const marginCents = Math.round(fare * 100) - costCents;
  const signal = marginCents < 0 ? 'vermelho' :
    marginCents * 60 >= targetPerHour * 100 * minutes ? 'verde' : 'amarelo';
  return { signal, distance, minutes, estimatedCost: costCents / 100, margin: marginCents / 100,
    marginPerHour: marginCents * 60 / (minutes * 100), source: cost.source } as const;
}

export function readOfferNumber(raw: string | undefined): number | null {
  if (!raw || !/^\d+(?:[.,]\d{1,4})?$/.test(raw.trim())) return null;
  const value = Number(raw.trim().replace(',', '.'));
  return Number.isFinite(value) && value > 0 ? value : null;
}
