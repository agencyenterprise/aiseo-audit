import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const OLDEST_SUPPORTED_NODE = oldestNodeThePackageSupports();
const DOCS_THAT_STATE_THE_NODE_VERSION = [
  "README.md",
  "docs/CLI.md",
  "docs/API.md",
];

describe("the oldest Node.js version the package supports", () => {
  it("is the oldest version CI tests", () => {
    expect(Math.min(...nodeVersionsTestedInCi())).toBe(
      majorOf(OLDEST_SUPPORTED_NODE),
    );
  });

  it.each(DOCS_THAT_STATE_THE_NODE_VERSION)(
    "is the version %s tells users to install",
    (doc) => {
      const versionsStated = nodeVersionsStatedIn(doc);
      expect(versionsStated.length).toBeGreaterThan(0);
      expect(new Set(versionsStated)).toEqual(new Set([OLDEST_SUPPORTED_NODE]));
    },
  );
});

function oldestNodeThePackageSupports(): string {
  const { engines } = JSON.parse(readFileSync("package.json", "utf8"));
  return String(engines.node).replace(">=", "");
}

function nodeVersionsTestedInCi(): number[] {
  const matrix = readFileSync(".github/workflows/ci.yml", "utf8").match(
    /node-version:\s*\[([^\]]+)\]/,
  );
  return (matrix?.[1] ?? "").split(",").map(Number);
}

function nodeVersionsStatedIn(doc: string): string[] {
  const text = readFileSync(doc, "utf8");
  return [
    ...text.matchAll(/Node\.js (\d+(?:\.\d+)*) or later/g),
    ...text.matchAll(/badge\/node-%3E%3D(\d+(?:\.\d+)*)-/g),
  ].map(([, version]) => version);
}

function majorOf(version: string): number {
  return Number(version.split(".")[0]);
}
