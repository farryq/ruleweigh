import fs from 'node:fs';
import path from 'node:path';
import type { RuleFinding, WeighRulesReport } from './types.js';

export interface RuleweighConfig {
  budget?: number;
  failOnError?: boolean;
  baseline?: string;
}

export function loadConfig(baseDir: string, explicitPath?: string): RuleweighConfig {
  const candidate = explicitPath
    ? path.resolve(explicitPath)
    : path.join(path.resolve(baseDir), '.ruleweighrc.json');
  if (!fs.existsSync(candidate) || !fs.statSync(candidate).isFile()) return {};
  return JSON.parse(fs.readFileSync(candidate, 'utf8')) as RuleweighConfig;
}

export interface BaselineFile {
  version: 1;
  generatedAt: string;
  count: number;
  fingerprints: string[];
}

export function findingFingerprint(f: RuleFinding): string {
  return `${f.file}::${f.code}::${f.line ?? 0}`;
}

export function saveBaseline(destPath: string, findings: RuleFinding[]): BaselineFile {
  const fps = Array.from(new Set(findings.map(findingFingerprint))).sort();
  const payload: BaselineFile = {
    version: 1,
    generatedAt: new Date().toISOString(),
    count: fps.length,
    fingerprints: fps,
  };
  fs.writeFileSync(destPath, JSON.stringify(payload, null, 2) + '\n', 'utf8');
  return payload;
}

export function loadBaseline(srcPath: string): Set<string> {
  const raw = JSON.parse(fs.readFileSync(srcPath, 'utf8')) as BaselineFile;
  return new Set(Array.isArray(raw.fingerprints) ? raw.fingerprints : []);
}

export function filterReportWithBaseline(
  report: WeighRulesReport,
  baselineSet: Set<string>
): WeighRulesReport {
  const kept = report.findings.filter((f) => !baselineSet.has(findingFingerprint(f)));
  return {
    ...report,
    findings: kept,
    errorCount: kept.filter((f) => f.severity === 'error').length,
    warningCount: kept.filter((f) => f.severity === 'warning').length,
  };
}

export function renderSarifReport(report: WeighRulesReport): string {
  return JSON.stringify(
    {
      $schema: 'https://json.schemastore.org/sarif-2.1.0.json',
      version: '2.1.0',
      runs: [
        {
          tool: {
            driver: {
              name: 'ruleweigh',
              version: '0.3.0',
              informationUri: 'https://github.com/farryq/ruleweigh',
            },
          },
          results: report.findings.map((f) => ({
            ruleId: f.code,
            level: f.severity === 'error' ? 'error' : f.severity === 'warning' ? 'warning' : 'note',
            message: { text: f.message },
            locations: [{ physicalLocation: { artifactLocation: { uri: f.file }, region: { startLine: f.line ?? 1 } } }],
          })),
        },
      ],
    },
    null,
    2
  );
}
