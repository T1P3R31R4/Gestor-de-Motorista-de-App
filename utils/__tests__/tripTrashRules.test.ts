import { describe, expect, it } from 'vitest';
import { TRASH_RETENTION_DAYS, trashEligibility, trashPeriod, daysUntilPurge, restorationState } from '../tripTrashRules';

describe('E5B — Lixeira de viagens', () => {
  it('padrão de recuperação é 7 dias', () => expect(TRASH_RETENTION_DAYS).toBe(7));
  it('não permite excluir turnos', () => expect(trashEligibility('completed', 'work_shift', 'passeio', 0, 'manual')).toBeTruthy());
  it('bloqueia receitas vinculadas', () => expect(trashEligibility('pending_review', 'trip', null, 1, 'automatic')).toContain('receitas'));
  it('bloqueia viagem profissional concluída', () => expect(trashEligibility('completed', 'trip', 'trabalho', 0, 'manual')).toContain('profissionais'));
  it('permite excluir viagem pessoal concluída sem receita', () => expect(trashEligibility('completed', 'trip', 'passeio', 0, 'automatic')).toBeNull());
  it('permite descartar pendência automática', () => expect(trashEligibility('pending_review', 'trip', null, 0, 'automatic')).toBeNull());
  it('não descarta gravação manual ativa', () => expect(trashEligibility('recording', 'trip', 'passeio', 0, 'manual')).toContain('Finalize'));
  it('descarta falso positivo automático ainda aberto', () => expect(trashEligibility('recording', 'trip', null, 0, 'automatic')).toBeNull());
  it('prazo ISO é exato e em UTC', () => {
    const p = trashPeriod(Date.parse('2026-11-16T00:00:00.000Z'));
    expect(p.expiresAt).toBe('2026-11-23T00:00:00.000Z');
    expect(daysUntilPurge(p.expiresAt, Date.parse('2026-11-22T10:00:00.000Z'))).toBe(1);
  });
  it('expiração não vira negativa', () => expect(daysUntilPurge('2026-11-17T00:00:00Z', Date.parse('2026-11-18T00:00:00Z'))).toBe(0));
  it('descarte legado não inventa prazo', () => expect(daysUntilPurge(null, Date.now())).toBeNull());
  it('restaura apenas estados finalizados', () => {
    expect(restorationState('completed')).toBe('completed');
    expect(restorationState('pending_review')).toBe('pending_review');
    expect(restorationState('recording')).toBeNull();
  });
});
