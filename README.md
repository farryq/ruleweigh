# ⚖️ ruleweigh

**Weigh & lint your `CLAUDE.md`, `AGENTS.md`, `.cursorrules`, `.cursor/rules/*.mdc`, `.github/copilot-instructions.md`, and `SKILL.md` files — before every AI agent turn pays the hidden context tax.**

[![CI](https://github.com/farryq/ruleweigh/actions/workflows/ci.yml/badge.svg)](https://github.com/farryq/ruleweigh/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Node >= 20](https://img.shields.io/badge/Node-%3E%3D20-339933?logo=node.js&logoColor=white)](https://nodejs.org)

> Sister CLI to [`mcpweigh`](https://github.com/mcpweigh/mcpweigh) (which audits MCP tool definitions) and [`slimharness`](https://github.com/farryq/slimharness) (stateless anti-snowball AI harness).

---

## Why `ruleweigh`?

Every always-loaded `CLAUDE.md`, `AGENTS.md`, or `.cursorrules` file gets injected into **every single turn** of your AI coding agent. Over months of team edits, rule files silently accumulate:

1. **Token Bloat**: 5,000+ always-loaded tokens quietly burning context and dollars on every turn.
2. **Broken File References**: Stale instructions pointing at renamed or deleted `src/...` files.
3. **Contradictory Directives**: `CLAUDE.md` says *"Always use pnpm"* while `.cursorrules` says *"Always use npm"*.
4. **Duplicate Instructions**: Copy-pasted bullets duplicated across multiple client rule files.
5. **Accidental Leaks**: Hardcoded API keys (`sk-...`, `ghp_...`, `AKIA...`) or personal `/Users/<name>/` paths committed into shared repo rules.

`ruleweigh` catches all 5 deterministically in **< 1 second**, 100% locally with zero network calls.

---

## Quick Start

```bash
# Preview immediately with built-in demo rules (no config needed)
npx @farryq/ruleweigh --demo

# Audit the current repository
npx @farryq/ruleweigh .

# Enforce a strict CI gate on pull requests
npx @farryq/ruleweigh . --budget 4000 --fail-on-error --format markdown

# Export a standalone dark-mode HTML report
npx @farryq/ruleweigh . --format html --out ruleweigh-report.html
```

---

## Supported Files (Auto-Discovered)

- **Claude Code**: `CLAUDE.md`, `CLAUDE.local.md`, `.claude/CLAUDE.md`
- **Codex / OpenAI Agents**: `AGENTS.md`
- **Cursor**: `.cursorrules`, `.cursor/rules/*.mdc` (respects `alwaysApply: true`)
- **GitHub Copilot**: `.github/copilot-instructions.md`
- **Windsurf / Cline**: `.windsurfrules`, `.clinerules`
- **Agent Skills**: `SKILL.md` and nested `**/SKILL.md` (counted as on-demand)

---

## License

[MIT](LICENSE) © 2026 ruleweigh contributors
