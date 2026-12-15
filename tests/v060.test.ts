import { describe, expect, it } from "vitest";
import { compactRuleMarkdown } from "../src/index.js";

describe("ruleweigh v0.6.0 compactRuleMarkdown", () => {
  it("strips HTML comments and excessive blank lines while reporting exact token savings", () => {
    const bloated = [
      "<!-- Auto-generated giant template comment block that wastes prompt tokens every turn -->",
      "# Project Rules",
      "",
      "",
      "",
      "- Always run vitest before commit   ",
      "",
      "",
      "<!-- Another internal note not needed by the model -->",
      "- Prefer strict TypeScript",
    ].join("\n");

    const res = compactRuleMarkdown(bloated);
    expect(res.compacted).not.toContain("<!--");
    expect(res.compacted).not.toContain("\n\n\n");
    expect(res.afterTokens).toBeLessThan(res.beforeTokens);
    expect(res.savedTokens).toBeGreaterThan(0);
  });
});
