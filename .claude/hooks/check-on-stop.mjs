// Claude Code Stop hook: runs `npm run check:quick` when Claude finishes a turn, and
// sends a failure back to Claude to fix.

import { spawnSync } from "node:child_process";
import { closeSync, mkdirSync, openSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const logFile = join(root, "logs", "check-quick.log");
// Claude Code cuts hook output at 10,000 characters. The summary is at the end, so keep that.
const MAX_OUTPUT = 8000;

function runQuickCheck() {
  mkdirSync(dirname(logFile), { recursive: true });
  const log = openSync(logFile, "w");
  const env = { ...process.env, NO_COLOR: "1" };
  // A shell, so npm's .cmd launcher works on Windows as well as Mac and Linux.
  const run = spawnSync("npm run check:quick", { cwd: root, env, stdio: ["ignore", log, log], shell: true });
  closeSync(log);
  return run.status === 0;
}

// Set when a Stop hook has already sent Claude back to work this turn. Blocking only once
// means a failure Claude can't fix doesn't keep it going forever.
const { stop_hook_active: alreadyBlocked } = JSON.parse(readFileSync(0, "utf8"));

if (!alreadyBlocked && !runQuickCheck()) {
  const reason = [
    "`npm run check:quick` failed. Fix the cause without weakening any rule, then run it again.",
    "This hook won't run again this turn, so if you can't get it to pass, tell the user what still fails.",
    `The end of the output is below, and all of it is in ${logFile}.`,
    "",
    readFileSync(logFile, "utf8").slice(-MAX_OUTPUT),
  ].join("\n");
  console.log(JSON.stringify({ decision: "block", reason }));
}
