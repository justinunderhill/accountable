// `npm test`: runs every test suite. The two unit test suites also fail if they
// cover less than 80% of the code. With --unit, skips the end-to-end tests.

import { runSteps } from "./run-steps.mjs";

const unitSuites = [
  { name: "Backend unit tests (pytest)", command: "npm run test:backend" },
  { name: "Frontend unit tests (Vitest)", command: "npm run test:frontend" },
];
const endToEndSuite = { name: "End-to-end tests (Playwright, Chrome)", command: "npm run test:e2e" };

runSteps("test suites", process.argv.includes("--unit") ? unitSuites : [...unitSuites, endToEndSuite]);
