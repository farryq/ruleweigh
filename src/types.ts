export type RuleClient =
  | 'claude-code'
  | 'codex-agents'
  | 'cursor'
  | 'copilot'
  | 'windsurf'
  | 'cline'
  | 'skill';

export type FindingSeverity = 'error' | 'warning' | 'info';

export type FindingCode =
  | 'token-bloat'
  | 'broken-file-ref'
  | 'duplicate-directive'
  | 'contradictory-directive'
  | 'leaked-secret'
  | 'local-machine-path';

export interface DiscoveredRuleFile {
  relPath: string;
  absPath: string;
  client: RuleClient;
  alwaysLoaded: boolean;
  content: string;
}

export interface RuleFinding {
  code: FindingCode;
  severity: FindingSeverity;
  file: string;
  line?: number;
  message: string;
}

export interface RuleFileReport {
  relPath: string;
  client: RuleClient;
  alwaysLoaded: boolean;
  tokens: number;
  lines: number;
  pctOf200k: number;
  findings: RuleFinding[];
}

export interface WeighRulesReport {
  rootDir: string;
  files: RuleFileReport[];
  totalTokens: number;
  alwaysLoadedTokens: number;
  pctOf200k: number;
  estUsdPer1kTurnsUncached: number;
  findings: RuleFinding[];
  errorCount: number;
  warningCount: number;
  budgetExceeded: boolean;
  budget?: number;
}
