CREATE TABLE IF NOT EXISTS applications (
  id         INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  company    TEXT NOT NULL,
  role       TEXT NOT NULL,
  link       TEXT,
  status     TEXT NOT NULL DEFAULT 'applied'
             CHECK (status IN ('applied', 'interview', 'offer', 'rejected')),
  applied_on DATE NOT NULL DEFAULT CURRENT_DATE,
  notes      TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);