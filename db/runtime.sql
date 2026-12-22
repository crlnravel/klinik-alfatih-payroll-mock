-- Run as the migration owner after creating a separate clinic_app login.
GRANT USAGE ON SCHEMA public TO clinic_app;
GRANT SELECT,INSERT,UPDATE ON users,positions,employees,payroll_periods,payrolls,payslip_emails TO clinic_app;
GRANT SELECT,INSERT,UPDATE,DELETE ON sessions,login_attempts,employee_components,payroll_items TO clinic_app;
GRANT SELECT,INSERT ON audit_logs TO clinic_app;
GRANT SELECT,UPDATE ON app_settings TO clinic_app;
GRANT SELECT ON salary_components TO clinic_app;
GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO clinic_app;
GRANT SELECT,INSERT,UPDATE,DELETE ON access_roles TO clinic_app;
GRANT DELETE ON users,positions,employees,payrolls TO clinic_app;
GRANT SELECT,INSERT,UPDATE,DELETE ON monthly_amounts TO clinic_app;
