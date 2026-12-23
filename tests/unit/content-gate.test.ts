import { spawnSync } from "node:child_process";
import path from "node:path";
import { describe, expect, it } from "vitest";

const GATE = path.resolve(__dirname, "../../scripts/content-integrity.mjs");
const LIVE = { FOUNDRY_POLICY_MODE: "production", FOUNDRY_ENFORCE_CANONICAL_HOST: "1" };

/** Runs the gate with only these variables, so the developer's own cannot interfere. */
function runGate(env: Record<string, string>) {
  const result = spawnSync(process.execPath, [GATE], {
    env: { PATH: process.env.PATH ?? "", ...env } as unknown as NodeJS.ProcessEnv,
    encoding: "utf8",
  });
  return { passed: result.status === 0, output: result.stdout };
}

describe("production content gate", () => {
  it("passes for the site as it is served", () => {
    expect(runGate(LIVE).passed).toBe(true);
  });

  it("asks for the CMS secrets once a CMS is connected", () => {
    const cms = { ...LIVE, SANITY_PROJECT_ID: "abc", SANITY_DATASET: "production" };
    const { passed, output } = runGate(cms);
    expect(passed).toBe(false);
    expect(output).toContain("DRAFT_MODE_SECRET is missing");
    expect(output).toContain("SANITY_WEBHOOK_SECRET is missing");
    expect(runGate({ ...cms, DRAFT_MODE_SECRET: "a", SANITY_WEBHOOK_SECRET: "b" }).passed).toBe(
      true,
    );
  });

  it.each([
    ["preview policy", { ...LIVE, FOUNDRY_POLICY_MODE: "preview" }],
    ["no canonical host", { FOUNDRY_POLICY_MODE: "production" }],
    ["test fixtures", { ...LIVE, FOUNDRY_CONTENT_FIXTURE: "e2e" }],
  ])("still blocks a deployment with %s", (_name, env) => {
    expect(runGate(env).passed).toBe(false);
  });
});
