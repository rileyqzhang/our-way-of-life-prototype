import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import type { TimelineEvent } from "@/lib/timeline/types";

const CANDIDATES = [
  "source-documents/timeline-events.json",
  "lib/timeline/fixtures/timeline-events.json",
];

/** Load archive timeline JSON for migration scripts only (not used at site runtime). */
export function loadTimelineEvents(cwd = process.cwd()): TimelineEvent[] {
  for (const relative of CANDIDATES) {
    const absolute = path.join(cwd, relative);
    if (!existsSync(absolute)) continue;
    return JSON.parse(readFileSync(absolute, "utf8")) as TimelineEvent[];
  }
  throw new Error(`Missing timeline events JSON. Tried: ${CANDIDATES.join(", ")}`);
}
