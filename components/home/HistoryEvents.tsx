"use client";

import { useState } from "react";

export type HistoryEvent = { period: string; title: string; description: string };

export function HistoryEvents({ events }: { events: HistoryEvent[] }) {
  const [activeEvent, setActiveEvent] = useState<number | null>(0);

  return (
    <ol>
      {events.map((event, index) => {
        const expanded = activeEvent === index;
        return (
          <li key={`${event.period}-${index}`}>
            <h3>
              <button
                type="button"
                id={`history-event-${index}`}
                aria-expanded={expanded}
                aria-controls={`history-detail-${index}`}
                onClick={() => setActiveEvent(expanded ? null : index)}
              >
                <span className="history-event-date">{event.period}</span>
                <span>{event.title}</span>
                <span className="history-event-toggle" aria-hidden="true">
                  {expanded ? "−" : "+"}
                </span>
              </button>
            </h3>
            <div id={`history-detail-${index}`} role="region" aria-labelledby={`history-event-${index}`} hidden={!expanded}>
              <p>{event.description}</p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
