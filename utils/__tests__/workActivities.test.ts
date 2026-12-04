import { describe, expect, it } from 'vitest';
import { activityKey, hasProfessionalVehicle, profileActivities, readWorkActivities, WORK_ACTIVITY_CATALOG } from '../workActivities';

describe('cadastro de atividades profissionais', () => {
  it('abre um perfil legado sem atribuir profissão', () => expect(readWorkActivities()).toEqual([]));
  it('preserva a ordem, acentos e atividades personalizadas ao restaurar', () => {
    const names = ['Táxi', 'Visitas técnicas', 'Entregas próprias'];
    expect(readWorkActivities(JSON.stringify(names))).toEqual(names);
  });
  it('unifica diferenças de espaços, caixa e composição Unicode', () => {
    expect(readWorkActivities(JSON.stringify(['  Táxi ', 'TA\u0301XI', 'Visitas   técnicas'])))
      .toEqual(['Táxi', 'Visitas técnicas']);
  });
  it('permite remover todas as atividades', () => expect(readWorkActivities('[]')).toEqual([]));
  it('rejeita dados inválidos sem convertê-los em um cadastro vazio', () => {
    for (const raw of ['{', '{}', '[""]', '[12]']) expect(() => readWorkActivities(raw)).toThrow();
  });
  it('mantém uma única entrada de cada atividade no catálogo', () => {
    expect(new Set(WORK_ACTIVITY_CATALOG.map(activityKey)).size).toBe(WORK_ACTIVITY_CATALOG.length);
  });
});

describe('atividades do onboarding e acesso ao perfil', () => {
  const passeio = { car_function: 'passeio', work_platforms: '["Outro App"]' };
  const trabalho = { car_function: 'trabalho', work_platforms: '["Uber","99","iFood"]' };

  it('oculta o cadastro sem veículo ou com apenas passeio', () => {
    expect(hasProfessionalVehicle([])).toBe(false);
    expect(hasProfessionalVehicle([passeio])).toBe(false);
  });
  it('mostra em perfil misto independentemente da ordem ou veículo ativo', () => {
    expect(hasProfessionalVehicle([passeio, trabalho])).toBe(true);
    expect(hasProfessionalVehicle([trabalho, passeio])).toBe(true);
  });
  it('preserva as escolhas originais e ignora plataformas de passeio', () => {
    expect(profileActivities(undefined, [passeio, trabalho])).toEqual(['Uber', '99', 'iFood']);
  });
  it('aceita cadastro profissional vazio', () => {
    expect(profileActivities(undefined, [{ ...trabalho, work_platforms: null }])).toEqual([]);
  });
  it('mantém a edição posterior, inclusive após remover tudo', () => {
    expect(profileActivities('["Visitas técnicas"]', [trabalho])).toEqual(['Visitas técnicas']);
    expect(profileActivities('[]', [trabalho])).toEqual([]);
  });
  it('aproveita os cadastros legados de vários veículos sem duplicar', () => {
    expect(profileActivities(undefined, [trabalho, { ...trabalho, work_platforms: '["uber","Loggi"]' }]))
      .toEqual(['Uber', '99', 'iFood', 'Loggi']);
  });
});
