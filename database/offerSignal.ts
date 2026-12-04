import { getOpenShift } from './services';
import { evaluateOffer, type OfferCost, type RideOffer } from '../utils/offerSignal';

// Vincula os dados capturados ao turno de origem. Uma oferta atrasada não
// pode aparecer se o motorista encerrar o turno ou trocar de veículo.
export async function evaluateActiveShiftOffer(
  session: { vehicleId: number; shiftId: number },
  offer: Partial<RideOffer>, cost: OfferCost | null, targetPerHour: number | null,
) {
  const current = await getOpenShift(undefined, 'work_shift');
  const matches = current && current.id === session.shiftId && current.veiculo_id === session.vehicleId;
  return evaluateOffer(matches ? session.shiftId : null, offer, cost, targetPerHour);
}
