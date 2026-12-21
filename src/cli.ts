#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import chalk from 'chalk';
import { Command } from 'commander';
import { analyzeRuleFiles, buildDemoRuleFiles } from './analyzer.js';
import { discoverRuleFiles } from './discovery.js';
import { compactRuleMarkdown, fixRuleFiles } from './fixer.js';
import { renderHtmlReport, renderMarkdownReport, renderTerminalReport } from './reporter.js';
import {
  filterReportWithBaseline,
  loadBaseline,
  loadConfig,
  renderSarifReport,
  saveBaseline,
} from './sarif_baseline.js';

const program = new Command();

program
  .name('ruleweigh')
  .description(
    'Weigh & lint CLAUDE.md, AGENTS.md, .cursorrules, and SKILL.md — catch token bloat, broken refs, conflicts, and leaked secrets.'
  )
  .version('0.7.0')
  .argument('[dir]', 'Workspace directory to scan', '.')
  .option('-f, --format <type>', 'Output format: table | json | markdown | html | sarif | summary', 'table')
  .option('-o, --out <path>', 'Write report to file')
  .option('--config <path>', 'Path to .ruleweighrc.json config file')
  .option('-b, --budget <tokens>', 'Fail with exit code 1 if always-loaded rule tokens exceed threshold')
  .option('--max-file-tokens <tokens>', 'Fail with exit code 1 if any single rule file exceeds this token count')
  .option('--save-baseline <path>', 'Save current findings as baseline JSON')
  .option('--baseline <path>', 'Filter out findings present in baseline JSON')
  .option('--fail-on-error', 'Fail with exit code 1 if any error-level finding is detected', false)
  .option('--fix', 'Auto-remove duplicate directives, redact secrets, and normalize local paths (backs up to .ruleweigh.bak)', false)
  .option('--compact', 'Strip HTML comments & excessive blank lines from rule files to reclaim prompt tokens', false)
  .option('--check-compact', 'Exit with code 1 if any rule file can be compacted further', false)
  .option('--dry-run', 'Preview --fix / --compact changes without modifying files', false)
  .option('--demo', 'Run with realistic demo rule files showing bloat, conflicts & leaks', false)
  .action((dir: string, opts) => {
    try {
      const cfg = opts.demo ? {} : loadConfig(dir, opts.config ? String(opts.config) : undefined);
      const budget =
        opts.budget !== undefined ? Number.parseInt(String(opts.budget), 10) : cfg.budget;
      const maxFileTokens =
        opts.maxFileTokens !== undefined ? Number.parseInt(String(opts.maxFileTokens), 10) : undefined;
      const files = opts.demo ? buildDemoRuleFiles() : discoverRuleFiles(dir);

      if (opts.checkCompact && !opts.demo) {
        let needsCompact = 0;
        for (const f of files) {
          const res = compactRuleMarkdown(f.content);
          if (res.savedTokens > 0 || res.compacted !== f.content) {
            needsCompact++;
            console.error(
              chalk.yellow(`! Uncompacted: ${f.relPath} (can save ${res.savedTokens} tokens / ${res.savedPct}%)`)
            );
          }
        }
        if (needsCompact === 0) {
          console.log(chalk.green('✓ All rule files are compact.'));
        } else {
          process.exitCode = 1;
        }
        return;
      }

      if (opts.compact && !opts.demo) {
        let totalSaved = 0;
        for (const f of files) {
          const res = compactRuleMarkdown(f.content);
          if (res.savedTokens > 0 || res.compacted !== f.content) {
            totalSaved += res.savedTokens;
            if (!opts.dryRun) {
              fs.writeFileSync(f.absPath, res.compacted, 'utf8');
            }
            console.log(
              chalk.green(`${opts.dryRun ? '[dry-run] Would compact' : '✓ Compacted'} ${f.relPath}`) +
                chalk.gray(` (${res.beforeTokens} → ${res.afterTokens} tokens, saved ${res.savedTokens} / ${res.savedPct}%)`)
            );
          }
        }
        if (totalSaved === 0) console.log(chalk.green('✓ Rule files are already compact.'));
        return;
      }

      if (opts.fix && !opts.demo) {
        const fixes = fixRuleFiles(files, { dryRun: Boolean(opts.dryRun) });
        const changed = fixes.filter((r) => r.changed);
        if (changed.length === 0) {
          console.log(chalk.green('✓ No auto-fixable issues found.'));
        } else {
          const verb = opts.dryRun ? '[dry-run] Would fix' : '✓ Fixed';
          for (const item of changed) {
            console.log(
              chalk.green(`${verb} ${item.relPath}`) +
                chalk.gray(
                  ` (deduped=${item.removedDuplicates}, secrets=${item.redactedSecrets}, paths=${item.normalizedPaths})`
                )
            );
          }
        }
        if (!opts.dryRun) {
          const refreshed = discoverRuleFiles(dir);
          const report = analyzeRuleFiles(refreshed, dir, {
            budget: Number.isFinite(budget) ? budget : undefined,
          });
          console.log(renderTerminalReport(report));
          return;
        }
        return;
      }

      let report = analyzeRuleFiles(files, dir, {
        budget: Number.isFinite(budget) ? budget : undefined,
        checkBrokenRefs: !opts.demo,
      });

      if (!opts.demo && opts.saveBaseline) {
        const saved = saveBaseline(path.resolve(String(opts.saveBaseline)), report.findings);
        console.log(chalk.green(`✓ Baseline saved (${saved.count} finding(s))`));
      }

      if (!opts.demo && opts.baseline && fs.existsSync(String(opts.baseline))) {
        report = filterReportWithBaseline(report, loadBaseline(String(opts.baseline)));
      }

      const fmt = String(opts.format).toLowerCase();
      let output: string;
      if (fmt === 'json') output = JSON.stringify(report, null, 2);
      else if (fmt === 'markdown') output = renderMarkdownReport(report);
      else if (fmt === 'html') output = renderHtmlReport(report);
      else if (fmt === 'sarif') output = renderSarifReport(report);
      else if (fmt === 'summary')
        output = `ruleweigh: ${report.files.length} file(s), ${report.alwaysLoadedTokens} always-loaded tokens | errors=${report.errorCount}`;
      else output = renderTerminalReport(report);

      if (opts.out) {
        const dest = path.resolve(String(opts.out));
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        fs.writeFileSync(dest, output, 'utf8');
        console.log(chalk.green(`✓ Report written to ${dest}`));
      } else {
        console.log(output);
      }

      if (!opts.demo && (report.budgetExceeded || (opts.failOnError && report.errorCount > 0))) {
        process.exitCode = 1;
      }
      if (!opts.demo && maxFileTokens !== undefined && Number.isFinite(maxFileTokens)) {
        const bloated = report.files.filter((f) => f.tokens > maxFileTokens);
        if (bloated.length > 0) {
          for (const b of bloated) {
            console.error(chalk.red(`✗ ${b.relPath}: ${b.tokens} tokens exceeds --max-file-tokens ${maxFileTokens}`));
          }
          process.exitCode = 1;
        }
      }
    } catch (err) {
      console.error(chalk.red(`Error: ${err instanceof Error ? err.message : String(err)}`));
      process.exitCode = 2;
    }
  });

program.parse();
