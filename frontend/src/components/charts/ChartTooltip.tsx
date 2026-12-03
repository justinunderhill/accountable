import type { ReactNode } from "react";

/** The tooltip panel every chart uses: a heading, the exact figure, and a line of detail. */
export function ChartTooltip({ heading, value, detail }: { heading: ReactNode; value: ReactNode; detail?: ReactNode }) {
  return (
    <div className="tt" role="tooltip">
      <div className="tt-h">{heading}</div>
      <div className="tt-v num">{value}</div>
      {detail && <div className="tt-s">{detail}</div>}
    </div>
  );
}

export const AXIS = {
  tick: { fill: "var(--ink-muted)", fontFamily: "JetBrains Mono, monospace", fontSize: 11 },
  stroke: "var(--divider)",
};
export const GRID = "var(--line)";
