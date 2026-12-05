import { describe, expect, it } from 'vitest';
import { evaluateOffer, offerCost, readOfferNumber } from '../offerSignal';

const print = { fare: 18.55, pickupKm: 2.9, pickupMin: 7, tripKm: 12.5, tripMin: 16 };
const cost = offerCost(0.5, 12, null, 0.3);

describe('Semáforo', () => {
  it('fica inativo fora de um turno mesmo com oferta completa ou dados incompletos', () => {
    expect(evaluateOffer(null, print, cost, 25)).toEqual({ signal: 'inativo' });
    expect(evaluateOffer(null, {}, null, null)).toEqual({ signal: 'inativo' });
  });
  it('considera aproximação e corrida no saldo e na meta por hora', () => {
    expect(evaluateOffer(1, print, cost, 25)).toMatchObject({
      signal: 'amarelo', distance: 15.4, minutes: 23, estimatedCost: 12.32, margin: 6.23,
    });
    expect(evaluateOffer(1, { ...print, fare: 28 }, cost, 25).signal).toBe('verde');
    expect(evaluateOffer(1, { ...print, fare: 10 }, cost, 25).signal).toBe('vermelho');
  });
  it('exige dados completos e aceita embarque imediato', () => {
    expect(evaluateOffer(1, { ...print, pickupKm: undefined }, cost, 25).signal).toBe('insuficiente');
    expect(evaluateOffer(1, print, null, 25).signal).toBe('insuficiente');
    expect(evaluateOffer(1, print, cost, null).signal).toBe('insuficiente');
    const immediate = { fare: 15, tripMin: 30, tripKm: 10, pickupKm: 0, pickupMin: 0 };
    expect(evaluateOffer(1, immediate, { perKm: 0.5, source: 'referencia' }, 20).signal).toBe('verde');
    expect(evaluateOffer(1, { ...print, fare: 12.32 }, cost, 25).signal).toBe('amarelo');
  });
  it('usa referência explícita e dá preferência ao histórico inclusive recarga gratuita', () => {
    expect(offerCost(null, 0, null, 0.3)).toBeNull();
    expect(offerCost(null, 0, 0.5, 0.3)).toEqual({ perKm: 0.8, source: 'referencia' });
    expect(offerCost(0, 0, 0.5, 0.2)).toEqual({ perKm: 0.2, source: 'consumo_estimado' });
    expect(cost?.source).toBe('consumo_medido');
  });
  it('aceita vírgula decimal e rejeita entradas inválidas', () => {
    expect(readOfferNumber('0,185')).toBe(0.185);
    for (const raw of ['', '-1', 'NaN', '1abc', '0']) expect(readOfferNumber(raw)).toBeNull();
  });
});
