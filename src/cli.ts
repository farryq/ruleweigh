#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import chalk from 'chalk';
import { Command } from 'commander';
import { analyzeRuleFiles, buildDemoRuleFiles } from './analyzer.js';
import { discoverRuleFiles } from './discovery.js';
import { renderHtmlReport, renderMarkdownReport, renderTerminalReport } from './reporter.js';

const program = new Command();

program
  .name('ruleweigh')
  .description(
    'Weigh & lint CLAUDE.md, AGENTS.md, .cursorrules, and SKILL.md — catch token bloat, broken refs, conflicts, and leaked secrets.'
  )
  .version('0.1.0')
  .argument('[dir]', 'Workspace directory to scan', '.')
  .option('-f, --format <type>', 'Output format: table | json | markdown | html', 'table')
  .option('-o, --out <path>', 'Write report to file')
  .option('-b, --budget <tokens>', 'Fail with exit code 1 if always-loaded rule tokens exceed threshold')
  .option('--fail-on-error', 'Fail with exit code 1 if any error-level finding is detected', false)
  .option('--demo', 'Run with realistic demo rule files showing bloat, conflicts & leaks', false)
  .action((dir: string, opts) => {
    try {
      const budget = opts.budget !== undefined ? Number.parseInt(String(opts.budget), 10) : undefined;
      const files = opts.demo ? buildDemoRuleFiles() : discoverRuleFiles(dir);
      const report = analyzeRuleFiles(files, dir, {
        budget: Number.isFinite(budget) ? budget : undefined,
        checkBrokenRefs: !opts.demo,
      });

      const fmt = String(opts.format).toLowerCase();
      let output: string;
      if (fmt === 'json') {
        output = JSON.stringify(report, null, 2);
      } else if (fmt === 'markdown') {
        output = renderMarkdownReport(report);
      } else if (fmt === 'html') {
        output = renderHtmlReport(report);
      } else {
        output = renderTerminalReport(report);
      }

      if (opts.out) {
        const dest = path.resolve(String(opts.out));
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        fs.writeFileSync(dest, output, 'utf8');
        console.log(chalk.green(`✓ Report written to ${dest}`));
      } else {
        console.log(output);
      }

      if (report.budgetExceeded || (opts.failOnError && report.errorCount > 0)) {
        process.exitCode = 1;
      }
    } catch (err) {
      console.error(chalk.red(`Error: ${err instanceof Error ? err.message : String(err)}`));
      process.exitCode = 2;
    }
  });

program.parse();
