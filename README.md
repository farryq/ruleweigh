# @farryq/ruleweigh

[![npm version](https://img.shields.io/npm/v/@farryq/ruleweigh)](https://www.npmjs.com/package/@farryq/ruleweigh)
[![CI](https://github.com/farryq/ruleweigh/actions/workflows/ci.yml/badge.svg)](https://github.com/farryq/ruleweigh/actions)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)

**Weigh, lint, fix & compact `CLAUDE.md`, `AGENTS.md`, `.cursorrules`, and `SKILL.md` — catch hidden context-window bloat, contradictory rules, broken file refs, and leaked API keys.**

## Real-World Workflows

```bash
# 1. Audit all AI instruction files in your repo
npx @farryq/ruleweigh .

# 2. Preview auto-fixes (dedupe repeated rules, redact leaked keys, normalize local paths)
npx @farryq/ruleweigh . --fix --dry-run

# 3. Compact bloated rule Markdown (strip HTML comments & extra blank lines) and see tokens saved
npx @farryq/ruleweigh . --compact --dry-run
npx @farryq/ruleweigh . --compact

# 4. Gate always-loaded instruction tokens in CI (fail if > 4,000 tokens)
npx @farryq/ruleweigh . --budget 4000 --fail-on-error --format sarif -o ruleweigh.sarif
```

## Real Terminal Output (`--demo`)

```text
  ruleweigh — AI Agent Rules & Skills Context Audit

┌─────────────────────────┬─────────────┬───────────┬────────┬────────┬────────┐
│ File                    │ Client      │ Loaded    │ Tokens │ % 200k │ Issues │
├─────────────────────────┼─────────────┼───────────┼────────┼────────┼────────┤
│ CLAUDE.md               │ claude-code │ always    │ 60     │ 0.03%  │ 2      │
├─────────────────────────┼─────────────┼───────────┼────────┼────────┼────────┤
│ .cursorrules            │ cursor      │ always    │ 29     │ 0.01%  │ 1      │
├─────────────────────────┼─────────────┼───────────┼────────┼────────┼────────┤
│ skills/release/SKILL.md │ skill       │ on-demand │ 16     │ 0.01%  │ 0      │
└─────────────────────────┴─────────────┴───────────┴────────┴────────┴────────┘

  Always-loaded context: 89 tokens (0.04% of 200k) · Est. $0.27 / 1k uncached turns
  Findings: 2 error(s) · 2 warning(s)

  [ERROR] (leaked-secret) CLAUDE.md:4 — Possible hardcoded OpenAI/Anthropic-style API key detected in rule file.
  [WARN]  (local-machine-path) CLAUDE.md:5 — Hardcoded personal filesystem path detected; use repo-relative paths instead.
  [WARN]  (duplicate-directive) .cursorrules:3 — Duplicate directive already declared in CLAUDE.md:2.
  [ERROR] (contradictory-directive) CLAUDE.md <-> .cursorrules — Package manager conflict (pnpm vs npm/yarn) detected.
```

## Programmatic API

```ts
import { compactRuleMarkdown, computeContextBudgetPct } from "@farryq/ruleweigh";

const { compacted, savedTokens, savedPct } = compactRuleMarkdown(rawClaudeMd);
```

## Related Tools

- **Weigh MCP Server Context Overhead**: [`@farryq/mcpweigh`](https://github.com/mcpweigh/mcpweigh)
- **Audit Full Repo Security in 1 Command**: [`@farryq/repoguard`](https://github.com/farryq/repoguard)
