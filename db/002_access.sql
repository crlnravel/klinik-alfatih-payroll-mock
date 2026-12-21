-- Apply once to the original payroll schema. Existing ADMINs keep their access.
ALTER TABLE users DROP CONSTRAINT users_role_check,
  ALTER COLUMN role SET DEFAULT 'VIEWER',
  ADD CONSTRAINT users_role_check CHECK (role IN ('SUPER_ADMIN','ADMIN','VIEWER'));
CREATE UNIQUE INDEX users_email_ci ON users(lower(email));
CREATE TABLE sessions (
  digest text PRIMARY KEY,
  user_id bigint NOT NULL REFERENCES users ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);
CREATE INDEX sessions_user_idx ON sessions(user_id);
CREATE INDEX sessions_expiry_idx ON sessions(expires_at);
CREATE TABLE login_attempts (
  email text PRIMARY KEY,
  attempts integer NOT NULL,
  started_at timestamptz NOT NULL
);
CREATE UNIQUE INDEX positions_name_ci ON positions(lower(name));
CREATE UNIQUE INDEX employee_code_ci ON employees(lower(employee_code));
