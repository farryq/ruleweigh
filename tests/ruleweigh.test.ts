import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { analyzeRuleFiles, buildDemoRuleFiles } from '../src/analyzer.js';
import { discoverRuleFiles } from '../src/discovery.js';
import { renderHtmlReport, renderMarkdownReport } from '../src/reporter.js';

const tempDirs: string[] = [];

function makeTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ruleweigh-test-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('ruleweigh', () => {
  it('discovers rule files across Claude Code, Cursor, and Skills and catches broken refs, duplicates, conflicts, and secrets', () => {
    const root = makeTempDir();
    fs.mkdirSync(path.join(root, 'src'), { recursive: true });
    fs.writeFileSync(path.join(root, 'src', 'real.ts'), 'export const x = 1;\n', 'utf8');
    fs.mkdirSync(path.join(root, 'skills', 'deploy'), { recursive: true });

    fs.writeFileSync(
      path.join(root, 'CLAUDE.md'),
      [
        '# Rules',
        '- Always use pnpm for every package installation in this repo.',
        '- Check `src/real.ts` and `src/ghost.ts` before editing.',
        '- Never paste sk-testABCDEFGHIJKLMNOPQRSTUV into configs.',
      ].join('\n'),
      'utf8'
    );
    fs.writeFileSync(
      path.join(root, '.cursorrules'),
      [
        '- Always use npm for every package installation in this repo.',
        '- Always use pnpm for every package installation in this repo.',
      ].join('\n'),
      'utf8'
    );
    fs.writeFileSync(
      path.join(root, 'skills', 'deploy', 'SKILL.md'),
      '# Deploy Skill\nRun build first.\n',
      'utf8'
    );

    const discovered = discoverRuleFiles(root);
    expect(discovered.map((f) => f.relPath).sort()).toEqual([
      '.cursorrules',
      'CLAUDE.md',
      'skills/deploy/SKILL.md',
    ]);

    const report = analyzeRuleFiles(discovered, root, { budget: 10 });
    expect(report.budgetExceeded).toBe(true);
    expect(report.findings.some((f) => f.code === 'broken-file-ref' && f.message.includes('src/ghost.ts'))).toBe(true);
    expect(report.findings.some((f) => f.code === 'broken-file-ref' && f.message.includes('src/real.ts'))).toBe(false);
    expect(report.findings.some((f) => f.code === 'leaked-secret')).toBe(true);
    expect(report.findings.some((f) => f.code === 'duplicate-directive')).toBe(true);
    expect(report.findings.some((f) => f.code === 'contradictory-directive')).toBe(true);

    expect(renderMarkdownReport(report)).toContain('ruleweigh Context & Lint Report');
    expect(renderHtmlReport(report)).toContain('<!doctype html>');
  });

  it('runs demo mode cleanly with realistic findings', () => {
    const report = analyzeRuleFiles(buildDemoRuleFiles(), '.', { checkBrokenRefs: false });
    expect(report.files).toHaveLength(3);
    expect(report.errorCount).toBeGreaterThan(0);
    expect(report.alwaysLoadedTokens).toBeGreaterThan(0);
  });
});
