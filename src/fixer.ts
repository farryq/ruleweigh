import fs from 'node:fs';
import { countTokens } from './analyzer.js';
import type { DiscoveredRuleFile } from './types.js';

export interface CompactResult {
  compacted: string;
  beforeTokens: number;
  afterTokens: number;
  savedTokens: number;
  savedPct: number;
}

export function compactRuleMarkdown(content: string): CompactResult {
  const beforeTokens = countTokens(content);
  const compacted = content
    .replace(/<!--[\s\S]*?-->/g, '')
    .split(/\r?\n/)
    .map((line) => line.replace(/[ \t]+$/g, ''))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim() + '\n';
  const afterTokens = countTokens(compacted);
  const savedTokens = Math.max(0, beforeTokens - afterTokens);
  const savedPct = beforeTokens > 0 ? Number(((savedTokens / beforeTokens) * 100).toFixed(1)) : 0;
  return { compacted, beforeTokens, afterTokens, savedTokens, savedPct };
}

export interface FixFileResult {
  relPath: string;
  absPath: string;
  backupPath: string;
  removedDuplicates: number;
  redactedSecrets: number;
  normalizedPaths: number;
  changed: boolean;
}

const SECRET_REPLACEMENTS: Array<{ regex: RegExp; placeholder: string }> = [
  { regex: /\bsk-[A-Za-z0-9_-]{20,}\b/g, placeholder: '${API_KEY}' },
  { regex: /\bgh[pousr]_[A-Za-z0-9]{20,}\b/g, placeholder: '${GITHUB_TOKEN}' },
  { regex: /\bAKIA[0-9A-Z]{16}\b/g, placeholder: '${AWS_ACCESS_KEY_ID}' },
];

const LOCAL_PATH_REPLACE_RE = /(?:\/Users\/[A-Za-z0-9._-]+\/|[A-Z]:\\Users\\[A-Za-z0-9._-]+\\)/g;

export function fixRuleFiles(
  files: DiscoveredRuleFile[],
  options: { dryRun?: boolean } = {}
): FixFileResult[] {
  const seenDirectives = new Set<string>();
  const results: FixFileResult[] = [];

  for (const file of files) {
    const originalLines = file.content.split(/\r?\n/);
    const outLines: string[] = [];
    let removedDuplicates = 0;
    let redactedSecrets = 0;
    let normalizedPaths = 0;

    for (const rawLine of originalLines) {
      let line = rawLine;

      // 1. Deduplicate repeated long bullet directives across files
      const trimmed = line.trim();
      if (/^[-*]\s+.{24,}$/.test(trimmed)) {
        const norm = trimmed
          .replace(/^[-*]\s+/, '')
          .toLowerCase()
          .replace(/[^a-z0-9\s]/g, '')
          .replace(/\s+/g, ' ')
          .trim();
        if (norm.length >= 20) {
          if (seenDirectives.has(norm)) {
            removedDuplicates += 1;
            continue;
          }
          seenDirectives.add(norm);
        }
      }

      // 2. Redact hardcoded secrets
      for (const item of SECRET_REPLACEMENTS) {
        const matches = line.match(item.regex);
        if (matches) {
          redactedSecrets += matches.length;
          line = line.replace(item.regex, item.placeholder);
        }
      }

      // 3. Normalize personal local filesystem paths
      const pathMatches = line.match(LOCAL_PATH_REPLACE_RE);
      if (pathMatches) {
        normalizedPaths += pathMatches.length;
        line = line.replace(LOCAL_PATH_REPLACE_RE, './');
      }

      outLines.push(line);
    }

    const newContent = outLines.join('\n');
    const changed = newContent !== file.content;
    const backupPath = `${file.absPath}.ruleweigh.bak`;

    if (changed && !options.dryRun) {
      if (!fs.existsSync(backupPath)) {
        fs.writeFileSync(backupPath, file.content, 'utf8');
      }
      fs.writeFileSync(file.absPath, newContent, 'utf8');
    }

    results.push({
      relPath: file.relPath,
      absPath: file.absPath,
      backupPath,
      removedDuplicates,
      redactedSecrets,
      normalizedPaths,
      changed,
    });
  }

  return results;
}
