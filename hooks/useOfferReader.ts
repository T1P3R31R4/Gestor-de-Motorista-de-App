import { useEffect } from 'react';
import { AppState } from 'react-native';
import { getActiveVehicle, getAllSettings } from '@/database/services';
import { getDatabase } from '@/database/connection';
import { evaluateActiveShiftOffer } from '@/database/offerSignal';
import { energyEstimate, type EnergyRow } from '@/utils/vehicleEnergy';
import { offerLabel } from '@/utils/offerLabel';
import { offerCost } from '@/utils/offerSignal';
import { offerReadSummary, parseUberOffer } from '@/utils/uberOffer';
import { offerReader, type ReaderEvent } from '@/modules/gestor-activity/src/offerReader';

async function classify(event: ReaderEvent) {
  const vehicle = await getActiveVehicle();
  if (vehicle?.id !== event.vehicleId) return null;
  const db = await getDatabase();
  const [settings, rows] = await Promise.all([getAllSettings(), db.getAllAsync<EnergyRow>(
    'SELECT * FROM energy_history WHERE veiculo_id = ? ORDER BY current_km, date, ABS(id)', [vehicle.id])]);
  const prefs = JSON.parse(settings['offer_preferences_' + vehicle.id] || '{}');
  const reserve = Number(settings['energy_reserve_' + vehicle.id] ?? settings.custo_previsto ?? '0.30');
  const estimate = energyEstimate(rows, vehicle.car_fuel, vehicle.consumo_estimado ?? Number(settings.consumo_estimado ?? '10'));
  const cost = offerCost(estimate.cost, estimate.measured, prefs?.reference ?? null, reserve);
  const offer = parseUberOffer(event.tokens);
  const target = prefs?.target ?? null;
  const result = await evaluateActiveShiftOffer(event, offer, cost, target);
  if (result.signal === 'inativo') return result;
  if (result.signal !== 'insuficiente') return { ...result, partialPrice: estimate.partialPrice };
  const missing: string[] = [];
  if (!offer.fare || !offer.tripMin || !offer.tripKm) missing.push(offerReadSummary(event.tokens));
  if (!cost) missing.push('Custo/km indisponível');
  if (typeof target !== 'number' || !Number.isFinite(target) || target < 0.01) missing.push('Meta/h indisponível');
  return { ...result, reason: missing.join('\n') || 'Revise os dados da oferta' };
}

export function useOfferReader(vehicleId: number | null, shiftId: number | null) {
  useEffect(() => {
    const reader = offerReader;
    if (!reader || !vehicleId || !shiftId) {
      reader?.arm(0, 0);
      return;
    }
    let active = true;
    const receive = async (event: ReaderEvent) => {
      if (event.vehicleId !== vehicleId || event.shiftId !== shiftId) return;
      try {
        const result = await classify(event);
        if (!active) return;
        if (!result || result.signal === 'inativo') {
          reader.result(event.generation, 'inativo', '');
        } else if (result.signal === 'insuficiente') {
          reader.result(event.generation, result.signal, '🔘 Dados insuficientes\n' + result.reason);
        } else {
          reader.result(event.generation, result.signal, offerLabel(result, Boolean(result.partialPrice)));
        }
      } catch {
        if (active) reader.result(event.generation, 'inativo', '');
      }
    };
    let sub = reader.addListener('offer', receive);
    reader.arm(vehicleId, shiftId);
    const app = AppState.addEventListener('change', state => {
      if (state !== 'active' || !active) return;
      // Refaz a inscrição ao voltar das configurações ou ao retomar um turno.
      sub.remove();
      sub = reader.addListener('offer', receive);
      reader.arm(vehicleId, shiftId);
    });
    return () => {
      active = false;
      app.remove();
      reader.arm(0, 0);
      sub.remove();
    };
  }, [vehicleId, shiftId]);
}
