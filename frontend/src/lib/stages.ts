export type Stage = "new" | "qualified" | "proposal" | "negotiation" | "won" | "lost";

export interface StageInfo {
  key: Stage;
  name: string;
  /** The fill for dots, bars and chart marks. */
  color: string;
  /** Badge class: a pale tint with ink of the same hue. */
  badge: string;
  probability: number;
  open: boolean;
}

// Colored by meaning. Raspberry is kept for things that need attention.
export const STAGES: StageInfo[] = [
  { key: "new", name: "New", color: "var(--cerulean)", badge: "badge-cerulean", probability: 10, open: true },
  {
    key: "qualified",
    name: "Qualified",
    color: "var(--marigold)",
    badge: "badge-marigold",
    probability: 25,
    open: true,
  },
  { key: "proposal", name: "Proposal", color: "var(--coral)", badge: "badge-coral", probability: 50, open: true },
  {
    key: "negotiation",
    name: "Negotiation",
    color: "var(--stage-negotiation)",
    badge: "badge-midnight",
    probability: 75,
    open: true,
  },
  { key: "won", name: "Won", color: "var(--sea-green)", badge: "badge-green", probability: 100, open: false },
  { key: "lost", name: "Lost", color: "var(--stage-lost)", badge: "badge-mist", probability: 0, open: false },
];

export const STAGE_KEYS: Stage[] = STAGES.map((s) => s.key);
export const OPEN_STAGES: Stage[] = STAGES.filter((s) => s.open).map((s) => s.key);

const BY_KEY = Object.fromEntries(STAGES.map((s) => [s.key, s])) as Record<Stage, StageInfo>;

export function stageInfo(stage: Stage): StageInfo {
  return BY_KEY[stage];
}

export function stageName(stage: Stage): string {
  return BY_KEY[stage].name;
}

export function defaultProbability(stage: Stage): number {
  return BY_KEY[stage].probability;
}

export function isOpenStage(stage: Stage): boolean {
  return BY_KEY[stage].open;
}

export function isClosedStage(stage: Stage): boolean {
  return !BY_KEY[stage].open;
}
