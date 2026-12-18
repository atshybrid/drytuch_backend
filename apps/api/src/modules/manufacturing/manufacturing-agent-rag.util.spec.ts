import { retrieveAgentKnowledge } from './manufacturing-agent-rag.util';

describe('retrieveAgentKnowledge', () => {
  it('maps discount questions to discount metric', () => {
    const r = retrieveAgentKnowledge('branch wise discount reporter today');
    expect(r.metricHint).toBe('discount');
    expect(r.chunks.length).toBeGreaterThan(0);
  });

  it('maps stock / batch vocabulary', () => {
    const r = retrieveAgentKnowledge('outlet fg batch stock low');
    expect(r.metricHint).toBe('stock');
  });
});
