import { describe, expect, it } from 'vitest';
import { canResumeManually, lifecycleForStatusChange, type SessionIdentity } from '../trackingSession';

const manualTrip: SessionIdentity = {
  capture_mode: 'manual', session_kind: 'trip', lifecycle_state: 'recording', end_time: null,
};

const automaticTrip: SessionIdentity = { ...manualTrip, capture_mode: 'automatic' };
const workShift: SessionIdentity = { ...manualTrip, session_kind: 'work_shift' };

describe('identidade persistida da sessão V8', () => {
  it('permite retomar apenas um deslocamento manual aberto', () => {
    expect(canResumeManually(manualTrip, 'trip')).toBe(true);
    expect(canResumeManually(automaticTrip, 'trip')).toBe(false);
    expect(canResumeManually(workShift, 'trip')).toBe(false);
  });
  it('não retoma automaticamente um registro legado ambíguo', () => {
    expect(canResumeManually({ ...manualTrip, capture_mode: 'legacy' }, 'trip')).toBe(false);
  });
  it('não confunde turno profissional com passeio', () => {
    expect(canResumeManually(workShift, 'work_shift')).toBe(true);
    expect(canResumeManually(manualTrip, 'work_shift')).toBe(false);
  });
  it('não retoma viagem encerrada mesmo que o modo seja manual', () => {
    expect(canResumeManually({ ...manualTrip, lifecycle_state: 'pending_review' }, 'trip')).toBe(false);
    expect(canResumeManually({ ...manualTrip, end_time: '2026-11-15T12:00:00Z' }, 'trip')).toBe(false);
    expect(canResumeManually(null, 'trip')).toBe(false);
  });
  it('pending sem encerramento significa gravação, não classificação', () => {
    expect(lifecycleForStatusChange('pending', false)).toBe('recording');
    expect(lifecycleForStatusChange('pending', true)).toBe('pending_review');
  });
  it('completado e descartado não podem ser confundidos com sessão aberta', () => {
    expect(lifecycleForStatusChange('completed', true)).toBe('completed');
    expect(lifecycleForStatusChange('discarded', true)).toBe('discarded');
  });
});
