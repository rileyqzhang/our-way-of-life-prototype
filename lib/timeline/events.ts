import type { TimelineEvent } from "@/lib/timeline/types";
import events from "../../source-documents/timeline-events.json";

/** Backup of the archive timeline (moved off the live site path). Used by migration scripts/tests only. */
export const timelineEvents = events as TimelineEvent[];
