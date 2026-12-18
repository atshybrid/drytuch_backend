import { resolveAgentQuery } from './manufacturing-agent-conversation.util';

describe('resolveAgentQuery', () => {
  it('understands Telugu/Hinglish today sales question without clarification', () => {
    const r = resolveAgentQuery({ question: 'today all sale enta' });
    expect(r.confidence).toBe('high');
    expect(r.missingSlot).toBeNull();
    expect(r.metricHint).toBe('sales');
    expect(r.period.from).toBe(r.period.to);
  });

  it('understands sales enti with explicit today', () => {
    const r = resolveAgentQuery({ question: 'eeroju sales enti' });
    expect(r.confidence).toBe('high');
    expect(r.metricHint).toBe('sales');
  });

  it('answers on greeting instead of blocking', () => {
    const r = resolveAgentQuery({ question: 'hi' });
    expect(r.confidence).toBe('high');
    expect(r.missingSlot).toBeNull();
  });

  it('asks topic for vague enta instead of defaulting to sales', () => {
    const r = resolveAgentQuery({ question: 'enta' });
    expect(r.missingSlot).toBe('metric');
    expect(r.metricHint).toBeNull();
  });

  it('detects attendance typos (today attadance)', () => {
    const r = resolveAgentQuery({ question: 'today attadance' });
    expect(r.metricHint).toBe('attendance');
    expect(r.period.from).toBe(r.period.to);
  });

  it('resolves scope follow-up to all companies', () => {
    const entities = [
      { id: 'a', legalName: 'CO Foods Pvt Ltd', isPrimary: true },
      { id: 'b', legalName: 'Child Brand GST', isPrimary: false },
    ];
    const r = resolveAgentQuery({
      question: 'All companies',
      session: { pendingSlot: 'scope', draftQuestion: 'today attendance' },
      legalEntities: entities,
    });
    expect(r.missingSlot).toBeNull();
    expect(r.scopeLegalEntityId).toBeNull();
    expect(r.metricHint).toBe('attendance');
  });

  it('strips sales tail from voice-style attendance question', () => {
    const r = resolveAgentQuery({ question: 'today attadance and sales profit' });
    expect(r.metricHint).toBe('attendance');
    expect(r.effectiveQuestion.toLowerCase()).not.toMatch(/\bsales\b/);
  });
});
