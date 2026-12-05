import { expect, it } from 'vitest';
import { editOfferMoney, formatOfferMoney } from '../offerMoney';

it('preserva reais inteiros, campo opcional vazio e frações de centavo por km', () => {
  expect(editOfferMoney('25', 2)).toBe('25');
  expect(formatOfferMoney(25, 2)).toBe('25,00');
  expect(editOfferMoney('R$ 1.250,50', 2)).toBe('1250,50');
  expect(editOfferMoney('0.1234', 4)).toBe('0,1234');
  expect(formatOfferMoney(0.1234, 4)).toBe('0,1234');
  expect(editOfferMoney('1,234', 2)).toBeNull();
  expect(editOfferMoney('', 4)).toBe('');
  expect(formatOfferMoney(null, 4)).toBe('');
});
