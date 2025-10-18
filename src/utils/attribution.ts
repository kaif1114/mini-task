import * as fs from 'fs';
import * as path from 'path';
import { fileURLToPath } from 'url';

export interface Event {
  id: string;
  type: 'message' | 'comment';
  profile_id: string;
  text: string;
  timestamp: string;
}

export interface AttributionResult {
  event_id: string;
  comment_id: string | null;
  status: 'attributed' | 'not_attributed';
  window_hours: number | null;
}

export const time_window = 48 * 60 * 60 * 1000;

export interface ProfileQueue {
  times: number[];
  ids: string[];
  start: number; 
}

export function getOrInitQueue(map: Map<string, ProfileQueue>, profileId: string): ProfileQueue {
  let q = map.get(profileId);
  if (!q) {
    q = { times: [], ids: [], start: 0 };
    map.set(profileId, q);
  }
  return q;
}

export function evictStale(q: ProfileQueue, nowMs: number) { 
  while (q.start < q.times.length && nowMs - q.times[q.start] > time_window) {
    q.start++;
  }
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export function readEvents(): Event[] {
  const eventsPath = path.join(__dirname, '..', '..', 'src', 'data', 'events.json');
  const eventsData = fs.readFileSync(eventsPath, 'utf-8');
  return JSON.parse(eventsData);
}

export function saveAttributionResults(results: AttributionResult[]): string {
  const outputPath = path.join(__dirname, '..', '..', 'src', 'output', 'attributed.json');
  fs.writeFileSync(outputPath, JSON.stringify(results, null, 2), 'utf-8');
  return outputPath;
}

