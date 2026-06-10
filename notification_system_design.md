# Notification System Design

---

## Stage 1

When a student logs in, they should see updates about placements, events, and results. So the backend needs to handle a few core things — fetching notifications, marking them read, sending new ones, and a way to push them in real time.

Here are the REST endpoints I'd design for this:

### GET /api/notifications
Fetch all notifications for the logged-in student.

```
Headers:
  Authorization: Bearer <token>

Response 200:
{
  "success": true,
  "total": 30,
  "notifications": [
    {
      "id": "uuid",
      "type": "Placement",
      "message": "Google hiring drive on 25th June",
      "isRead": false,
      "createdAt": "2026-06-10T10:00:00Z"
    }
  ]
}
```

### GET /api/notifications/top?n=10
Fetch the top N most important unread notifications, ranked by type and recency.

```
Response 200:
{
  "success": true,
  "topN": 10,
  "notifications": [ ... ]
}
```

### PATCH /api/notifications/:id/read
Mark a specific notification as read.

```
Response 200:
{
  "success": true,
  "message": "Marked as read"
}
```

### POST /api/notifications
Used by admin or system to send a notification to one or more students.

```
Body:
{
  "studentIds": ["id1", "id2"],
  "type": "Placement",
  "message": "Amazon drive scheduled for next week"
}

Response 201:
{
  "success": true,
  "notificationsSent": 2
}
```

### DELETE /api/notifications/:id
Remove a notification.

```
Response 200:
{
  "success": true
}
```

---

### Real-time notifications — WebSockets

For real-time delivery I'd use **WebSockets (Socket.IO)**. When a new notification is created, the server pushes it directly to the student's socket room. The frontend listens and adds it to the UI instantly — no polling needed.

```js
// Server side — push to specific student
io.to(`student_${studentId}`).emit("new_notification", {
  id: "uuid",
  type: "Placement",
  message: "TCS drive tomorrow",
  createdAt: "2026-06-10T10:00:00Z"
});

// Client side — listen for it
socket.on("new_notification", (data) => {
  addToInbox(data);
});
```

I chose WebSockets over polling because polling wastes bandwidth hitting the server every few seconds even when there's nothing new. WebSockets stay connected and only fire when something actually happens. SSE was another option but it's one-way only — WebSockets give flexibility if we need two-way communication later.

---

## Stage 2

### Database choice — PostgreSQL

I'd go with PostgreSQL here. The data is structured (fixed fields, clear relationships between students and notifications), and PostgreSQL handles that well. It also has native ENUM support which maps directly to our notification types, and indexing options that become important at scale.

### Schema

```sql
CREATE TABLE students (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(100) NOT NULL,
  email VARCHAR(150) UNIQUE NOT NULL,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE TYPE notification_type AS ENUM ('Placement', 'Result', 'Event');

CREATE TABLE notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  type notification_type NOT NULL,
  message TEXT NOT NULL,
  is_read BOOLEAN DEFAULT false,
  created_at TIMESTAMP DEFAULT NOW()
);
```

### Queries for the Stage 1 APIs

Fetch all notifications for a student:
```sql
SELECT id, type, message, is_read, created_at
FROM notifications
WHERE student_id = $1
ORDER BY created_at DESC;
```

Fetch only unread:
```sql
SELECT id, type, message, created_at
FROM notifications
WHERE student_id = $1 AND is_read = false
ORDER BY created_at DESC;
```

Mark as read:
```sql
UPDATE notifications
SET is_read = true
WHERE id = $1 AND student_id = $2;
```

Insert a new notification:
```sql
INSERT INTO notifications (student_id, type, message)
VALUES ($1, $2, $3)
RETURNING id, created_at;
```

### Problems at scale and how I'd handle them

As data grows, a few things break down:

- **Slow reads** — without indexes, every query scans the whole table. Fix: add indexes on `student_id`, `is_read`, `created_at`.
- **Table size** — 50k students each getting many notifications adds up fast. Fix: partition the table by month so old data doesn't slow down current queries.
- **Write spikes** — mass notification events (like placement season) can flood the DB. Fix: use a job queue to insert in batches instead of all at once.

---

## Stage 3

The slow query in question:

```sql
SELECT * FROM notifications
WHERE studentID = 1042 AND isRead = false
ORDER BY createdAt DESC;
```

**Is it accurate?** Functionally yes — it gets unread notifications for a student, newest first. But `SELECT *` pulls all columns including `message` (which can be long), even when you might only need `id` and `type`. Better to select only what you need.

**Why is it slow?** No index exists. The DB has to read all 5 million rows and filter down. That's a full sequential scan — very expensive.

**Fix — add a partial index:**

```sql
CREATE INDEX idx_notifications_student_unread
ON notifications (student_id, created_at DESC)
WHERE is_read = false;
```

This index only covers unread rows, so it stays small and fast. The query goes from scanning 5M rows to jumping directly to the few unread ones for that student.

**Should you index every column?** No. Every index you add slows down inserts and updates because the DB has to maintain all of them. You end up paying the cost on writes to gain speed on reads. Only index columns that actually appear in your WHERE or ORDER BY clauses in real queries.

**Find students who got a Placement notification in the last 7 days:**

```sql
SELECT DISTINCT student_id
FROM notifications
WHERE type = 'Placement'
  AND created_at >= NOW() - INTERVAL '7 days';
```

---

## Stage 4

The problem here is that every page load triggers a fresh DB query. With 50,000 students this adds up fast and the DB gets hammered.

**Option 1 — Redis cache**

Cache each student's notification list with a short TTL (say 60 seconds). On a request, check Redis first. If there's a cached result, return it directly without touching the DB. On cache miss, query the DB and store the result.

- Good: massive reduction in DB queries, sub-millisecond reads from cache
- Trade-off: data can be up to 60 seconds stale. Also need to bust the cache when a new notification arrives, which adds complexity.

**Option 2 — HTTP ETags**

Return a hash of the response as an ETag header. The client sends it back on the next request. If nothing changed, return 304 Not Modified without any data.

- Good: no extra infrastructure
- Trade-off: still hits your server on every request, just skips the response body if unchanged. Doesn't fully remove DB pressure.

**Option 3 — Pagination**

Load 20 notifications at a time instead of all at once.

- Good: smaller, faster queries
- Trade-off: doesn't reduce the number of hits, just reduces how much each one costs

**What I'd actually do:** Combine Redis caching with WebSocket push. Cache the list for 60s, but when a new notification is created, push it over WebSocket so the client appends it to the local list without re-fetching. This way most page loads hit cache and real-time events still feel instant.

---

## Stage 5

The proposed implementation:

```
function notify_all(student_ids, message):
    for student_id in student_ids:
        send_email(student_id, message)
        save_to_db(student_id, message)
        push_to_app(student_id, message)
```

**Problems I see:**

1. It processes 50,000 students one by one sequentially. At even 100ms per student that's over an hour.
2. If `send_email` fails at student 200, the whole loop crashes. The remaining 49,800 get nothing.
3. No retry — failed emails just disappear.
4. `save_to_db` and `send_email` are tightly coupled. If the email API is slow, the DB write waits.

**Should DB save and email happen together?** No. Email is an external side effect — you can't roll it back. The correct order is: save to DB first (so the record exists), then trigger the email async. If the email fails, the DB record is still there and you can retry the email from it.

**Redesigned approach — job queue:**

```
function notify_all(student_ids, message, type):
    // Step 1: bulk insert all records in one transaction — fast and atomic
    notifications = bulk_insert_to_db(student_ids, message, type)

    // Step 2: push each notification as a job onto a queue
    for notification in notifications:
        queue.push({
            notificationId: notification.id,
            studentId: notification.studentId,
            message: message
        })
    // Returns immediately

// Worker (multiple instances run in parallel):
function process_job(job):
    try:
        send_email(job.studentId, job.message)
        push_to_app(job.studentId, job.message)
        mark_as_delivered(job.notificationId)
    catch error:
        if job.retries < 3:
            queue.retry(job, delay=exponential_backoff(job.retries))
        else:
            move_to_dead_letter_queue(job)
```

This way the bulk insert is one fast transaction, workers run in parallel across all students, and a failure for 200 students doesn't affect the other 49,800. Anything that permanently fails goes to a dead-letter queue for manual review.

---

## Stage 6

### Priority Inbox — Top N notifications

**Approach: min-heap of size N**

The goal is to find the top 10 most important notifications from a potentially large list, and handle new ones coming in over time.

Priority is scored as:
- `Placement = 3`, `Result = 2`, `Event = 1`
- Within the same type, newer timestamps win
- Combined score: `typeWeight × 10^13 + unix_timestamp_ms`

The reason for the large multiplier is to ensure type always dominates over recency — a 5 minute old Placement always beats a brand new Event.

**Why a min-heap instead of sorting?**

Sorting everything is O(M log M). With a min-heap of size N, I only maintain the top N candidates. Each new notification either gets added (if the heap isn't full) or replaces the current minimum (if it scores higher). This runs in O(M log N) — faster when N is small like 10 or 20.

As new notifications arrive in real-time, the heap updates in O(log N) per insertion, which is efficient enough to run inline.

See the actual implementation in `notification_app_be/src/priorityQueue.js`.
