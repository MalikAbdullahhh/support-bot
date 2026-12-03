CREATE TABLE IF NOT EXISTS daily (
  day TEXT PRIMARY KEY,
  n INTEGER NOT NULL
);
-- questions people ask on the live page (the page says they are logged). No IP, no cookie, no user id.
CREATE TABLE IF NOT EXISTS asks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ts INTEGER NOT NULL,
  q TEXT NOT NULL,
  refused INTEGER NOT NULL,
  reason TEXT,
  top_score REAL,
  ms INTEGER NOT NULL
);
