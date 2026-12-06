import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { analyzeRuleFiles, buildDemoRuleFiles } from '../src/analyzer.js';
import {
  filterReportWithBaseline,
  loadBaseline,
  renderSarifReport,
  saveBaseline,
} from '../src/sarif_baseline.js';

describe('ruleweigh v0.3.0 SARIF & baseline', () => {
  it('emits valid SARIF 2.1.0 and filters baseline findings', () => {
    const rep = analyzeRuleFiles(buildDemoRuleFiles(), '.', { checkBrokenRefs: false });
    const sarif = JSON.parse(renderSarifReport(rep));
    expect(sarif.version).toBe('2.1.0');
    expect(sarif.runs[0].tool.driver.name).toBe('ruleweigh');
    expect(sarif.runs[0].results.length).toBe(rep.findings.length);

    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ruleweigh-v3-'));
    const bl = path.join(tmp, 'baseline.json');
    saveBaseline(bl, rep.findings);
    const filtered = filterReportWithBaseline(rep, loadBaseline(bl));
    expect(filtered.findings).toHaveLength(0);
    expect(filtered.errorCount).toBe(0);
    fs.rmSync(tmp, { recursive: true, force: true });
  });
});
