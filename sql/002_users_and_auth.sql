-- users, and every application now belongs to one user.

CREATE TABLE IF NOT EXISTS users (
  id            INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  email         TEXT NOT NULL UNIQUE,   
  password_hash TEXT NOT NULL,          
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- A foreign key links each application to its owner.
ALTER TABLE applications ADD COLUMN IF NOT EXISTS user_id INTEGER REFERENCES users(id) ON DELETE CASCADE;

DELETE FROM applications WHERE user_id IS NULL;
ALTER TABLE applications ALTER COLUMN user_id SET NOT NULL;

CREATE INDEX IF NOT EXISTS idx_applications_user_applied ON applications (user_id, applied_on DESC);
CREATE INDEX IF NOT EXISTS idx_applications_user_status ON applications (user_id, status);
