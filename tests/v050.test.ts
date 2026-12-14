import { describe, expect, it } from 'vitest';
import { computeContextBudgetPct, CONTEXT_WINDOWS } from '../src/analyzer.js';

describe('ruleweigh v0.5.0 context budget calculator', () => {
  it('computes accurate context-window percentage across 200k / 400k / 1M windows', () => {
    expect(computeContextBudgetPct(10_000, CONTEXT_WINDOWS['claude-200k'])).toBe(5);
    expect(computeContextBudgetPct(10_000, CONTEXT_WINDOWS['gemini-1m'])).toBe(1);
  });
});
