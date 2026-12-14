import fs from 'node:fs';
import path from 'node:path';
import { encode } from 'gpt-tokenizer';
import type { DiscoveredRuleFile, RuleFileReport, RuleFinding, WeighRulesReport } from './types.js';

const SECRET_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  { label: 'OpenAI/Anthropic-style API key', regex: /\bsk-[A-Za-z0-9_-]{20,}\b/ },
  { label: 'GitHub PAT', regex: /\bgh[pousr]_[A-Za-z0-9]{20,}\b/ },
  { label: 'AWS Access Key', regex: /\bAKIA[0-9A-Z]{16}\b/ },
  { label: 'Private key block', regex: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/ },
];

const LOCAL_PATH_RE = /(?:\/Users\/[A-Za-z0-9._-]+\/|[A-Z]:\\Users\\[A-Za-z0-9._-]+\\)/;

const BACKTICK_PATH_RE = /`((?:src|tests|app|lib|packages|scripts|plugins|\.github)\/[A-Za-z0-9._/-]+\.[A-Za-z0-9]+)`/g;

const CONTRADICTION_PAIRS: Array<{ label: string; a: RegExp; b: RegExp }> = [
  { label: 'Package manager conflict (pnpm vs npm/yarn)', a: /\balways use pnpm\b/i, b: /\balways use (?:npm|yarn)\b/i },
  { label: 'Indentation conflict (tabs vs spaces)', a: /\buse tabs\b/i, b: /\buse (?:\d+\s+)?spaces\b/i },
  { label: 'Quote style conflict (single vs double quotes)', a: /\balways use single quotes\b/i, b: /\balways use double quotes\b/i },
  { label: 'Comment policy conflict (never vs always comment)', a: /\bnever (?:add|write) comments\b/i, b: /\balways (?:add|write) comments\b/i },
  { label: 'Mocking policy conflict (never mock vs always mock)', a: /\bnever mock\b/i, b: /\balways mock\b/i },
  { label: 'Test runner conflict (always use vitest vs always use jest)', a: /\balways use vitest\b/i, b: /\balways use jest\b/i },
  { label: 'Type safety conflict (never use any vs allow any)', a: /\bnever use any\b/i, b: /\b(?:allow|freely use) any\b/i },
];

export const CONTEXT_WINDOWS: Record<string, number> = {
  'claude-200k': 200_000,
  'gpt5-400k': 400_000,
  'gemini-1m': 1_000_000,
};

export function computeContextBudgetPct(tokens: number, windowTokens = 200_000): number {
  if (windowTokens <= 0) return 0;
  return Number(((tokens / windowTokens) * 100).toFixed(2));
}

export function countTokens(text: string): number {
  return encode(text).length;
}

export function analyzeRuleFiles(
  files: DiscoveredRuleFile[],
  rootDir: string,
  options: { budget?: number; checkBrokenRefs?: boolean } = {}
): WeighRulesReport {
  const root = path.resolve(rootDir);
  const checkRefs = options.checkBrokenRefs ?? true;
  const fileReports: RuleFileReport[] = [];
  const allFindings: RuleFinding[] = [];
  const seenDirectives = new Map<string, { file: string; line: number }>();

  for (const file of files) {
    const tokens = countTokens(file.content);
    const lines = file.content.split(/\r?\n/);
    const findings: RuleFinding[] = [];

    if (file.alwaysLoaded && tokens > 4000) {
      findings.push({
        code: 'token-bloat',
        severity: 'warning',
        file: file.relPath,
        message: `Always-loaded rule file is ${tokens.toLocaleString()} tokens (>4,000). Split domain-specific rules into on-demand SKILL.md or scoped .mdc files.`,
      });
    }

    lines.forEach((rawLine, idx) => {
      const lineno = idx + 1;
      for (const sec of SECRET_PATTERNS) {
        if (sec.regex.test(rawLine)) {
          findings.push({
            code: 'leaked-secret',
            severity: 'error',
            file: file.relPath,
            line: lineno,
            message: `Possible hardcoded ${sec.label} detected in rule file.`,
          });
        }
      }

      if (LOCAL_PATH_RE.test(rawLine)) {
        findings.push({
          code: 'local-machine-path',
          severity: 'warning',
          file: file.relPath,
          line: lineno,
          message: `Hardcoded personal filesystem path detected; use repo-relative paths instead.`,
        });
      }

      if (checkRefs) {
        BACKTICK_PATH_RE.lastIndex = 0;
        let match: RegExpExecArray | null;
        while ((match = BACKTICK_PATH_RE.exec(rawLine)) !== null) {
          const refPath = match[1];
          if (!fs.existsSync(path.join(root, refPath))) {
            findings.push({
              code: 'broken-file-ref',
              severity: 'warning',
              file: file.relPath,
              line: lineno,
              message: `Referenced file \`${refPath}\` does not exist in workspace (stale rule).`,
            });
          }
        }
      }

      const trimmed = rawLine.trim();
      if (/^[-*]\s+.{24,}$/.test(trimmed)) {
        const norm = trimmed
          .replace(/^[-*]\s+/, '')
          .toLowerCase()
          .replace(/[^a-z0-9\s]/g, '')
          .replace(/\s+/g, ' ')
          .trim();
        const prev = seenDirectives.get(norm);
        if (prev) {
          findings.push({
            code: 'duplicate-directive',
            severity: 'warning',
            file: file.relPath,
            line: lineno,
            message: `Duplicate directive already declared in ${prev.file}:${prev.line}.`,
          });
        } else if (norm.length >= 20) {
          seenDirectives.set(norm, { file: file.relPath, line: lineno });
        }
      }
    });

    fileReports.push({
      relPath: file.relPath,
      client: file.client,
      alwaysLoaded: file.alwaysLoaded,
      tokens,
      lines: lines.length,
      pctOf200k: Number(((tokens / 200_000) * 100).toFixed(2)),
      findings,
    });
    allFindings.push(...findings);
  }

  // Cross-file contradiction checks
  const combined = files.map((f) => ({ relPath: f.relPath, content: f.content }));
  for (const pair of CONTRADICTION_PAIRS) {
    const hitA = combined.find((f) => pair.a.test(f.content));
    const hitB = combined.find((f) => pair.b.test(f.content));
    if (hitA && hitB) {
      const finding: RuleFinding = {
        code: 'contradictory-directive',
        severity: 'error',
        file: `${hitA.relPath} <-> ${hitB.relPath}`,
        message: `${pair.label} detected across active instruction files.`,
      };
      allFindings.push(finding);
    }
  }

  const totalTokens = fileReports.reduce((acc, f) => acc + f.tokens, 0);
  const alwaysLoadedTokens = fileReports
    .filter((f) => f.alwaysLoaded)
    .reduce((acc, f) => acc + f.tokens, 0);

  // $3.00 / 1M input tokens (Claude Sonnet 4.5 uncached baseline) * 1,000 turns
  const estUsdPer1kTurnsUncached = Number((((alwaysLoadedTokens * 1000) / 1_000_000) * 3.0).toFixed(2));
  const errorCount = allFindings.filter((f) => f.severity === 'error').length;
  const warningCount = allFindings.filter((f) => f.severity === 'warning').length;
  const budgetExceeded = options.budget !== undefined ? alwaysLoadedTokens > options.budget : false;

  return {
    rootDir: root,
    files: fileReports,
    totalTokens,
    alwaysLoadedTokens,
    pctOf200k: Number(((alwaysLoadedTokens / 200_000) * 100).toFixed(2)),
    estUsdPer1kTurnsUncached,
    findings: allFindings,
    errorCount,
    warningCount,
    budgetExceeded,
    budget: options.budget,
  };
}

export function buildDemoRuleFiles(): DiscoveredRuleFile[] {
  return [
    {
      relPath: 'CLAUDE.md',
      absPath: '/demo/CLAUDE.md',
      client: 'claude-code',
      alwaysLoaded: true,
      content: [
        '# Project Rules',
        '- Always use pnpm for installing dependencies and running workspace scripts.',
        '- Always write unit tests for every public function in `src/deleted-legacy-file.ts`.',
        '- Never commit API keys such as sk-demoABCDEFGHIJKLMNOPQRSTUV.',
        '- Local cache lives at /Users/alice/dev/cache/.',
      ].join('\n'),
    },
    {
      relPath: '.cursorrules',
      absPath: '/demo/.cursorrules',
      client: 'cursor',
      alwaysLoaded: true,
      content: [
        '# Cursor Rules',
        '- Always use npm for installing dependencies and running workspace scripts.',
        '- Always use pnpm for installing dependencies and running workspace scripts.',
      ].join('\n'),
    },
    {
      relPath: 'skills/release/SKILL.md',
      absPath: '/demo/skills/release/SKILL.md',
      client: 'skill',
      alwaysLoaded: false,
      content: '# Release Skill\nRun `npm test` and bump semver before tagging.\n',
    },
  ];
}
