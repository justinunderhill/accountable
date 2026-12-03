// Runs commands one after another, even after one fails, then prints a summary
// and exits with an error if any failed. Node built-ins only.

import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

function runStep(step) {
  console.log(`\n=== ${step.name} ===\n`);
  const started = Date.now();
  // A shell, so npm's .cmd launcher works on Windows as well as Mac and Linux.
  const run = spawnSync(step.command, { cwd: root, stdio: "inherit", shell: true });
  return { name: step.name, ok: run.status === 0, seconds: ((Date.now() - started) / 1000).toFixed(1) };
}

export function runSteps(kind, steps) {
  const results = steps.map(runStep);
  console.log(`\n=== Summary of the ${kind} ===\n`);
  for (const r of results) console.log(`  ${r.ok ? "PASS" : "FAIL"}  ${r.name} (${r.seconds}s)`);
  const failed = results.filter((r) => !r.ok);
  console.log(failed.length ? `\n${failed.length} of ${results.length} ${kind} failed.\n` : `\nAll ${kind} passed.\n`);
  process.exit(failed.length ? 1 : 0);
}
