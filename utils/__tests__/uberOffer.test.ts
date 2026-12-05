import { describe, expect, it } from 'vitest';
import { parseUberOffer } from '../uberOffer';
import { evaluateOffer } from '../offerSignal';

const print = 'R$ 18,55|R$1,20/km|7 min|2.9 km|16 minutos|12.5 km';

describe('Leitura do cartão Uber Driver', () => {
  it('ignora a taxa por km e preserva a ordem dos dois trechos do print', () => {
    const offer = parseUberOffer(print);
    expect(offer).toEqual({ fare: 18.55, pickupMin: 7, pickupKm: 2.9, tripMin: 16, tripKm: 12.5 });
    expect(evaluateOffer(1, offer, { perKm: 0.8, source: 'consumo_medido' }, 25).signal).toBe('amarelo');
    expect(evaluateOffer(null, offer, null, null).signal).toBe('inativo');
  });
  it('aceita metros e vírgula decimal', () => {
    expect(parseUberOffer('R$ 1.018,55|1 min|250 m|16 min|12,5 km').pickupKm).toBe(0.25);
    expect(parseUberOffer('R$ 1.018,55|1 min|250 m|16 min|12,5 km').fare).toBe(1018.55);
  });
  it('recusa dados ausentes, horas não suportadas e tarifas ambíguas', () => {
    for (const partial of ['7 min|2,9 km|16 min|12 km', print + '|R$ 4,00',
      'R$18,55|7 min|2 km|1 h|16 min|12 km', 'R$18,55|7 min|16 min|2 km|12 km', 'R$18,55|16 min|12 km']) {
      expect(parseUberOffer(partial)).toEqual({});
    }
  });
});

describe('Ofertas observadas no Samsung', () => {
  it.each([
    ['8,94', '1,66', 6, 2.3, 7, 3.1, 'amarelo'],
    ['10,33', '2,35', 6, 2.3, 6, 2.1, 'verde'],
    ['6,69', '2,03', 7, 1.5, 6, 1.8, 'amarelo'],
    ['11,74', '1,26', 6, 3.1, 13, 6.2, 'amarelo'],
    ['22,80', '2,24', 6, 1.7, 20, 8.5, 'verde'],
  ] as const)('interpreta o cartão de R$ %s', (fare, rate, pMin, pKm, tMin, tKm, signal) => {
    const tokens = [pMin + ' min', pKm + ' km', tMin + ' minutos', tKm + ' km'];
    const prefix = 'R$ ' + fare + '|R$' + rate + '/km|';
    for (const seq of [tokens, [...tokens, ...tokens], tokens.flatMap(t => [t, t]),
      [tokens[1], tokens[0], tokens[3], tokens[2]]]) {
      const offer = parseUberOffer(prefix + seq.join('|'));
      expect(evaluateOffer(1, offer, { perKm: 0.80, source: 'consumo_medido' }, 25).signal).toBe(signal);
    }
  });
});
