import { describe, expect, it } from 'vitest';
import { consumptionUnit, energyEstimate, type EnergyRow } from '../vehicleEnergy';

const charge = (quantity: number, total_paid: number | null): EnergyRow => ({
  source: 'Eletricidade', quantity, total_paid, current_km: 100, is_full_tank: 0,
});
describe('energia por veículo', () => {
  it('pondera kWh pagos e gratuitos e mantém preço ausente como pendente', () => {
    expect(consumptionUnit('Elétrico')).toBe('kWh/100 km');
    const rows = [charge(10, 20), charge(10, 0)];
    expect(energyEstimate(rows, 'Elétrico', 15).cost).toBeCloseTo(0.15);
    const partial = energyEstimate([...rows, charge(3, null)], 'Elétrico', 15);
    expect(partial.cost).toBeCloseTo(0.15);
    expect(partial.partialPrice).toBe(true);
    expect(energyEstimate([charge(10, 0), charge(3, null)], 'Elétrico', 15).cost).toBeNull();
    expect(energyEstimate([charge(10, 0)], 'Elétrico', 15).cost).toBe(0);
  });
  it('soma os parciais do mesmo combustível entre dois tanques cheios', () => {
    const row = (current_km: number, quantity: number, is_full_tank: number): EnergyRow => ({
      current_km, quantity, is_full_tank, source: 'Gasolina', total_paid: quantity * 6,
    });
    const rows = [row(1000, 30, 1), row(1100, 10, 0), row(1300, 20, 1)];
    expect(energyEstimate(rows, 'Flex', 8).measured).toBe(10);
    expect(energyEstimate(rows, 'Flex', 8).cost).toBeCloseTo(0.6);
    const legacy = rows.map(row => ({...row, source: null}));
    expect(energyEstimate(legacy, 'Gasolina', 12).cost).toBeCloseTo(0.6);
    expect(energyEstimate([{...rows[0], source: null}], 'Flex', 8).cost).toBeNull();
    expect(energyEstimate([...rows, charge(5, 5)], 'Híbrido', 8).cost).toBeNull();
  });
});
