import chalk from 'chalk';
import Table from 'cli-table3';
import type { WeighRulesReport } from './types.js';

export function renderTerminalReport(report: WeighRulesReport): string {
  const lines: string[] = [];
  lines.push(chalk.bold.cyan('\n  ruleweigh — AI Agent Rules & Skills Context Audit\n'));

  const table = new Table({
    head: ['File', 'Client', 'Loaded', 'Tokens', '% 200k', 'Issues'],
    style: { head: ['cyan'] },
  });

  for (const f of report.files) {
    table.push([
      f.relPath,
      f.client,
      f.alwaysLoaded ? chalk.yellow('always') : chalk.gray('on-demand'),
      f.tokens.toLocaleString(),
      `${f.pctOf200k}%`,
      f.findings.length > 0 ? chalk.red(String(f.findings.length)) : chalk.green('0'),
    ]);
  }
  lines.push(table.toString());

  lines.push(
    `\n  Always-loaded context: ${chalk.bold(report.alwaysLoadedTokens.toLocaleString())} tokens (${report.pctOf200k}% of 200k) · Est. ${chalk.bold(`$${report.estUsdPer1kTurnsUncached.toFixed(2)}`)} / 1k uncached turns`
  );
  lines.push(
    `  Findings: ${chalk.red(`${report.errorCount} error(s)`)} · ${chalk.yellow(`${report.warningCount} warning(s)`)}\n`
  );

  for (const finding of report.findings) {
    const tag =
      finding.severity === 'error'
        ? chalk.red(`[ERROR]`)
        : finding.severity === 'warning'
          ? chalk.yellow(`[WARN]`)
          : chalk.blue(`[INFO]`);
    const loc = finding.line ? `${finding.file}:${finding.line}` : finding.file;
    lines.push(`  ${tag} (${finding.code}) ${chalk.bold(loc)} — ${finding.message}`);
  }

  if (report.budgetExceeded && report.budget !== undefined) {
    lines.push(
      chalk.red(
        `\n  ✗ Always-loaded rule budget exceeded: ${report.alwaysLoadedTokens.toLocaleString()} > ${report.budget.toLocaleString()} tokens`
      )
    );
  }
  return `${lines.join('\n')}\n`;
}

export function renderMarkdownReport(report: WeighRulesReport): string {
  const rows = report.files.map(
    (f) =>
      `| \`${f.relPath}\` | ${f.client} | ${f.alwaysLoaded ? 'always' : 'on-demand'} | ${f.tokens.toLocaleString()} | ${f.pctOf200k}% | ${f.findings.length} |`
  );
  const findingsMd =
    report.findings.length === 0
      ? '_No issues found._'
      : report.findings
          .map(
            (f) =>
              `- **[${f.severity.toUpperCase()}]** \`${f.code}\` (\`${f.file}${f.line ? `:${f.line}` : ''}\`): ${f.message}`
          )
          .join('\n');

  return [
    '## ruleweigh Context & Lint Report',
    '',
    `- **Always-loaded tokens**: ${report.alwaysLoadedTokens.toLocaleString()} (${report.pctOf200k}% of 200k)`,
    `- **Est. cost / 1k uncached turns**: $${report.estUsdPer1kTurnsUncached.toFixed(2)}`,
    `- **Findings**: ${report.errorCount} error(s), ${report.warningCount} warning(s)`,
    '',
    '| File | Client | Loaded | Tokens | % 200k | Issues |',
    '| :--- | :--- | :---: | ---: | ---: | ---: |',
    ...rows,
    '',
    '### Findings',
    findingsMd,
    '',
  ].join('\n');
}

export function renderHtmlReport(report: WeighRulesReport): string {
  const esc = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const rows = report.files
    .map(
      (f) =>
        `<tr><td><code>${esc(f.relPath)}</code></td><td>${esc(f.client)}</td><td>${f.alwaysLoaded ? 'always' : 'on-demand'}</td><td>${f.tokens.toLocaleString()}</td><td>${f.pctOf200k}%</td><td>${f.findings.length}</td></tr>`
    )
    .join('');
  const items = report.findings
    .map(
      (f) =>
        `<li class="${esc(f.severity)}"><strong>[${esc(f.severity.toUpperCase())}]</strong> <code>${esc(f.code)}</code> (${esc(f.file)}${f.line ? `:${f.line}` : ''}) — ${esc(f.message)}</li>`
    )
    .join('');

  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>ruleweigh Report</title><style>body{background:#0b1020;color:#e5e7eb;font-family:system-ui,sans-serif;max-width:920px;margin:2rem auto;padding:0 1rem}table{width:100%;border-collapse:collapse;margin:1rem 0}th,td{border-bottom:1px solid #1f2937;padding:.6rem;text-align:left}th{color:#38bdf8}.error{color:#f87171}.warning{color:#fbbf24}</style></head><body><h1>ruleweigh Context &amp; Lint Report</h1><p>Always-loaded: <strong>${report.alwaysLoadedTokens.toLocaleString()}</strong> tokens (${report.pctOf200k}% of 200k) &middot; Est. <strong>$${report.estUsdPer1kTurnsUncached.toFixed(2)}</strong> / 1k turns</p><table><thead><tr><th>File</th><th>Client</th><th>Loaded</th><th>Tokens</th><th>% 200k</th><th>Issues</th></tr></thead><tbody>${rows}</tbody></table><h2>Findings (${report.findings.length})</h2><ul>${items || '<li>No issues found.</li>'}</ul></body></html>`;
}
