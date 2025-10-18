import {  AttributionResult, readEvents, saveAttributionResults, ProfileQueue, getOrInitQueue, evictStale  } from './utils/attribution.js';
/*
Approach:
Assuming we are handling events at a scale, events are fetched from the database already sorted by timestamp (ascending).
Instead of iterating over all events for every message, we iterate only once over the sorted stream and maintain, per profile_id, a rolling 48-hour window of comments.

For each event as we stream:
- Evict comments older than (currentTime - 48h) from that profile's queue.
- If it's a comment, append it to the queue.
- If it's a message, attribute to the most recent comment in the queue (if any).

This reduces processing time significantly when processing events at a scale
and keeps memory bounded by the number of recent comments per active profile.
*/


const events = readEvents();
const results: AttributionResult[] = [];

// Map of recent comments per profile (within rolling 48h window)
const recentByProfile = new Map<string, ProfileQueue>();

// Since events are already sorted ascending by timestamp, a single pass would suffice
for (const e of events) {
  const t = new Date(e.timestamp).getTime();
  const q = getOrInitQueue(recentByProfile, e.profile_id);

  // Remove comments older than 48h
  evictStale(q, t);

  if (e.type === 'comment') {
    q.times.push(t);
    q.ids.push(e.id);
  } else {
    // For a message, attribute to the most recent eligible comment if there is any
    const hasItems = q.ids.length - q.start > 0;
    if (hasItems) {
      const lastIdx = q.ids.length - 1;
      const commentId = q.ids[lastIdx];
      const windowMs = t - q.times[lastIdx];
      const windowHours = windowMs / (60 * 60 * 1000);
      results.push({
        event_id: e.id,
        comment_id: commentId,
        status: 'attributed',
        window_hours: Math.round(windowHours * 100) / 100
      });
    } else {
      results.push({
        event_id: e.id,
        comment_id: null,
        status: 'not_attributed',
        window_hours: null
      });
    }
  }
}

saveAttributionResults(results);

