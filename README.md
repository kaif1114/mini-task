# Tentative Unipile Polling & AI Classification Plan (Not Final)

## 1. Unipile Polling System
### How It Works

- A scheduled job runs for each user
- Fetches new LinkedIn events: DMs, connection requests, profile views
- Only pulls data after the user's last_sync_timestamp to avoid duplicates

Architecture

Cron/Scheduler → BullMQ Job Queue → Unipile Poller Worker
                                    ↓
                            Store events in Firestore
                                    ↓
                            Update last_sync_timestamp

### Key Features

**Duplicate Prevention:**
- Each event stored with unique ID (`event_id + user_id + timestamp`)
- Database rejects duplicates automatically
- Redis cache for quick checks on recently processed events

**Rate Limit Handling:**
- Exponential backoff on 429 errors
- Spread user polls across the time window (not all at once)
- Pause polling for after 3 consecutive failures

**Data Safety:**
- Only update `last_sync_timestamp` after ALL events saved successfully
- Failed jobs retry 3 times via BullMQ
- Persistent failed jobs queue for manual review

---

## 2. AI Classification Flow

### How It Works
When a DM event is stored:
1. **Immediately** save the DM to database with status `"pending"`
2. **Queue** an AI classification job (don't wait for result)
3. **Return** API response instantly
4. **Background worker** processes AI classification separately

### Architecture
```
DM Event Saved → Queue AI Job → Return API Response (fast)
                      ↓
              Background Worker
                      ↓
          POST to AI Classifier API
                      ↓
        Update lead status in database
```

### Key Features

**Non-Blocking:**
- Main API never waits for slow AI responses
- Classification happens in background workers
- Frontend can poll for updates or use webhooks

**Safe Retries:**
- Check if classification already exists before each AI call
- 3 retry attempts with exponential backoff
- Timeout protection

**Error Handling:**
- Circuit breaker pauses jobs if error rate >50%
- Failed jobs after 3 retries → manual review queue
- Detailed logging for debugging

---

## 3. Attribution Logic

### Matching DMs to Comments
When a DM arrives from a LinkedIn profile:
1. Query comments made by user to that sender in past **48 hours**
2. Use Firestore index on `(user_id, target_profile_id, timestamp)` for fast lookup
3. Pick **most recent** matching comment
4. Store attribution link: `event_id → comment_id`
5. If no match found: mark as `"unattributed"`

---

## 4. Data Flow Summary
```
1. User posts comment → Frontend logs to /comments API
                              ↓
                    Store in comments table

2. Every 10-15 min → Poll Unipile for events
                              ↓
                    Store in engagement_events table
                              ↓
                    Run attribution matching
                              ↓
                    Store in attributions table

3. If event is DM → Queue AI classification job
                              ↓
                    Background worker calls AI API
                              ↓
                    Store result in leads table

4. Frontend calls → /comments, /leads, /stats APIs
                              ↓
                    Return aggregated data