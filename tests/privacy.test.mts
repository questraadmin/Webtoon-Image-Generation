import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import test from "node:test";
import manifest from "../package.json" with { type: "json" };

test("all Next commands use the same privacy launcher", () => {
  for (const [name, command] of Object.entries({
    dev: "dev --hostname 127.0.0.1",
    build: "build",
    start: "start --hostname 127.0.0.1",
    typecheck: "typegen && tsc --noEmit",
  })) {
    assert.equal(manifest.scripts[name as keyof typeof manifest.scripts], "node scripts/next.mjs " + command);
  }
});

test("Next reports telemetry disabled without a caller opt-out", () => {
  const env: NodeJS.ProcessEnv = { ...process.env, NO_COLOR: "1" };
  delete env.NEXT_TELEMETRY_DISABLED;
  delete env.FORCE_COLOR;
  const status = execFileSync(process.execPath, ["scripts/next.mjs", "telemetry", "status"],
    { env, encoding: "utf8" });
  assert.match(status, /Status: Disabled/);
});
