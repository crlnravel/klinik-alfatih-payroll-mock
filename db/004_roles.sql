CREATE TABLE access_roles (
  code varchar(20) PRIMARY KEY,
  name varchar(48) NOT NULL CHECK (length(trim(name))>0),
  permissions text[] NOT NULL,
  revision integer NOT NULL DEFAULT 1,
  CHECK (permissions <@ ARRAY['directory','payroll','write','slips','settings']::text[]),
  CHECK ('payroll'=ANY(permissions) OR NOT permissions && ARRAY['write','slips','settings']::text[])
);
CREATE UNIQUE INDEX access_roles_name ON access_roles(lower(name));
INSERT INTO access_roles(code,name,permissions) VALUES
  ('SUPER_ADMIN','Super Admin','{directory,payroll,write,slips,settings}'),
  ('ADMIN','Admin','{directory,payroll,write,slips,settings}'),
  ('VIEWER','Viewer','{payroll}');
ALTER TABLE users DROP CONSTRAINT users_role_check,
 ADD CONSTRAINT users_access_role FOREIGN KEY(role) REFERENCES access_roles(code);
