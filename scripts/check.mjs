// `npm run check`: every check a change must pass. `npm run check:quick` passes
// --quick, which skips the end-to-end tests.

import { runSteps } from "./run-steps.mjs";

const quick = process.argv.includes("--quick");

runSteps("checks", [
  { name: "Frontend format (Prettier)", command: "npx prettier --check ." },
  { name: "Frontend lint (ESLint)", command: "npx eslint --max-warnings 0 ." },
  { name: "Frontend types (tsc)", command: "npm run typecheck --workspace frontend" },
  { name: "Backend format (ruff)", command: "uv run ruff format --check" },
  { name: "Backend lint (ruff)", command: "uv run ruff check" },
  { name: "Backend types (ty)", command: "uv run ty check" },
  { name: "Secrets in git history (gitleaks)", command: "gitleaks git . --no-banner --redact --verbose" },
  {
    name: "Secrets in the working folder (gitleaks)",
    command: "gitleaks dir . --config gitleaks-folder.toml --no-banner --redact --verbose",
  },
  quick
    ? { name: "Unit tests and coverage", command: "node scripts/test.mjs --unit" }
    : { name: "All tests and coverage", command: "npm test" },
]);
