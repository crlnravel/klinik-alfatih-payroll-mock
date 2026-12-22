-- Apply once. Records can be deleted while payslip and account history stay.
ALTER TABLE payrolls ALTER COLUMN employee_id DROP NOT NULL,
  DROP CONSTRAINT payrolls_employee_id_fkey,
  ADD CONSTRAINT payrolls_employee_id_fkey FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE SET NULL;
ALTER TABLE payroll_periods DROP CONSTRAINT payroll_periods_finalized_by_fkey,
  ADD CONSTRAINT payroll_periods_finalized_by_fkey FOREIGN KEY (finalized_by) REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE payslip_emails DROP CONSTRAINT payslip_emails_sent_by_fkey,
  ADD CONSTRAINT payslip_emails_sent_by_fkey FOREIGN KEY (sent_by) REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE audit_logs ADD COLUMN actor_name text, ADD COLUMN target_name text,
  DROP CONSTRAINT audit_logs_user_id_fkey,
  ADD CONSTRAINT audit_logs_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL;
UPDATE audit_logs a SET actor_name=u.name FROM users u WHERE u.id=a.user_id;
UPDATE audit_logs a SET target_name=u.name FROM users u WHERE a.entity_type='user' AND u.id=a.entity_id;
