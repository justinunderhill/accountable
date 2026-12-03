// Claude Code PreToolUse hook: stops Claude editing a .env file, in any folder.

import { readFileSync } from "node:fs";
import { basename } from "node:path";

// Any case, because Windows and Mac treat .ENV as the same file.
const isEnvFile = (path) => basename(path).toLowerCase() === ".env";

// There's no reliable way to tell whether a shell command writes to a file, so any command
// that names .env is stopped. Names such as process.env and .env.example are fine.
const namesEnvFile = (command) => /(?<![\w.-])\.env(?![\w.-])/i.test(command);

const { tool_input: input } = JSON.parse(readFileSync(0, "utf8"));

if (isEnvFile(input.file_path ?? input.notebook_path ?? "") || namesEnvFile(input.command ?? "")) {
  const permissionDecisionReason =
    "Blocked by .claude/hooks/block-env-edits.mjs: .env holds the user's secrets, so only they edit it. " +
    "Ask them to make the change. Shell commands that name .env are blocked too, even ones that only mention it: " +
    "use the Grep tool to search for the name, and the Write tool for text that includes it.";
  console.log(
    JSON.stringify({
      hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: "deny", permissionDecisionReason },
    }),
  );
}
