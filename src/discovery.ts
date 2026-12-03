import fs from 'node:fs';
import path from 'node:path';
import type { DiscoveredRuleFile, RuleClient } from './types.js';

const ROOT_RULE_FILES: Array<{ rel: string; client: RuleClient; alwaysLoaded: boolean }> = [
  { rel: 'CLAUDE.md', client: 'claude-code', alwaysLoaded: true },
  { rel: 'CLAUDE.local.md', client: 'claude-code', alwaysLoaded: true },
  { rel: '.claude/CLAUDE.md', client: 'claude-code', alwaysLoaded: true },
  { rel: 'AGENTS.md', client: 'codex-agents', alwaysLoaded: true },
  { rel: '.cursorrules', client: 'cursor', alwaysLoaded: true },
  { rel: '.github/copilot-instructions.md', client: 'copilot', alwaysLoaded: true },
  { rel: '.windsurfrules', client: 'windsurf', alwaysLoaded: true },
  { rel: '.clinerules', client: 'cline', alwaysLoaded: true },
  { rel: 'SKILL.md', client: 'skill', alwaysLoaded: false },
];

const IGNORE_DIRS = new Set(['node_modules', '.git', 'dist', 'build', '.venv', 'venv', '__pycache__']);

function walkDirectory(root: string, dir: string, depth: number, maxDepth: number, out: DiscoveredRuleFile[]): void {
  if (depth > maxDepth) return;
  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    if (IGNORE_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    const rel = path.relative(root, full).replace(/\\/g, '/');
    if (entry.isDirectory()) {
      walkDirectory(root, full, depth + 1, maxDepth, out);
    } else if (entry.isFile()) {
      if (entry.name === 'SKILL.md' && rel !== 'SKILL.md') {
        out.push({
          relPath: rel,
          absPath: full,
          client: 'skill',
          alwaysLoaded: false,
          content: fs.readFileSync(full, 'utf8'),
        });
      } else if (rel.startsWith('.cursor/rules/') && (entry.name.endsWith('.mdc') || entry.name.endsWith('.md'))) {
        const content = fs.readFileSync(full, 'utf8');
        const alwaysApply = /alwaysApply\s*:\s*true/i.test(content);
        out.push({
          relPath: rel,
          absPath: full,
          client: 'cursor',
          alwaysLoaded: alwaysApply,
          content,
        });
      }
    }
  }
}

export function discoverRuleFiles(rootDir: string): DiscoveredRuleFile[] {
  const root = path.resolve(rootDir);
  const found: DiscoveredRuleFile[] = [];
  const seen = new Set<string>();

  for (const item of ROOT_RULE_FILES) {
    const abs = path.join(root, item.rel);
    if (fs.existsSync(abs) && fs.statSync(abs).isFile()) {
      seen.add(item.rel);
      found.push({
        relPath: item.rel,
        absPath: abs,
        client: item.client,
        alwaysLoaded: item.alwaysLoaded,
        content: fs.readFileSync(abs, 'utf8'),
      });
    }
  }

  walkDirectory(root, root, 0, 3, found);
  return found.filter((f, idx, arr) => arr.findIndex((x) => x.relPath === f.relPath) === idx);
}
