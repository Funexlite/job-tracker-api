-- a row every time an application enters a status.

CREATE TABLE IF NOT EXISTS status_history (
  id             INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  application_id INTEGER NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
  status         TEXT NOT NULL CHECK (status IN ('applied', 'interview', 'offer', 'rejected')),
  changed_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_status_history_application ON status_history (application_id, changed_at);

-- Give existing applications a starting history row (only those that have none yet)
INSERT INTO status_history (application_id, status, changed_at)
SELECT a.id, a.status, a.created_at
FROM applications a
WHERE NOT EXISTS (SELECT 1 FROM status_history h WHERE h.application_id = a.id);
