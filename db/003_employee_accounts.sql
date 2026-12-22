-- Apply once in a transaction, after provisioning the initial owner.
ALTER TABLE users ADD COLUMN employee_id bigint REFERENCES employees(id) ON DELETE RESTRICT;
UPDATE users u SET employee_id=e.id FROM employees e WHERE lower(e.email)=lower(u.email);

-- Unmatched legacy logins must never add a paid employee to a new period.
INSERT INTO positions(name) SELECT 'Administrasi' WHERE EXISTS
  (SELECT FROM users WHERE employee_id IS NULL) ON CONFLICT DO NOTHING;
WITH created AS (
  INSERT INTO employees(employee_code,full_name,email,position_id,is_active,notes)
  SELECT 'ACC-' || u.id,u.name,u.email,p.id,false,'Migrasi akun. Verifikasi sebelum mengaktifkan penggajian.'
  FROM users u CROSS JOIN positions p WHERE p.name='Administrasi' AND u.employee_id IS NULL
  RETURNING id,email
)
UPDATE users u SET employee_id=c.id FROM created c WHERE u.email=c.email;
ALTER TABLE users ALTER COLUMN employee_id SET NOT NULL, ADD CONSTRAINT users_employee_unique UNIQUE(employee_id);
