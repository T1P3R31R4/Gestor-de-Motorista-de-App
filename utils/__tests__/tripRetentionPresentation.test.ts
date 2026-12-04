import { describe, expect, it } from 'vitest';
import { canPurgeTripLocation, formatRetentionCount } from '@/utils/tripRetentionPresentation';

describe('trip retention presentation E6.2', () => {
  it('bloqueia limpeza sem prévia', () => expect(canPurgeTripLocation(null)).toBe(false));
  it('bloqueia quando não há vencidos', () => expect(canPurgeTripLocation({ archivedTrips: 10, rawDue: 0, routeDue: 0, eligibleAfterClassification: 5 })).toBe(false));
  it('habilita apenas para dados brutos vencidos', () => expect(canPurgeTripLocation({ archivedTrips: 10, rawDue: 1, routeDue: 0, eligibleAfterClassification: 5 })).toBe(true));
  it('habilita apenas para rotas vencidas', () => expect(canPurgeTripLocation({ archivedTrips: 10, rawDue: 0, routeDue: 1, eligibleAfterClassification: 5 })).toBe(true));
  it('bloqueia ação durante processamento', () => expect(canPurgeTripLocation({ archivedTrips: 10, rawDue: 1, routeDue: 1, eligibleAfterClassification: 5 }, true)).toBe(false));
  it('formata contagens válidas sem inventar dados', () => {
    expect(formatRetentionCount(null)).toBe('—');
    expect(formatRetentionCount(-1)).toBe('—');
    expect(formatRetentionCount(1234)).toBe('1.234');
  });
});
