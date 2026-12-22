-- Apply once. Pay that changes every month is entered per month and never carried over.
ALTER TABLE salary_components ADD COLUMN monthly boolean NOT NULL DEFAULT false;
UPDATE salary_components SET monthly=true WHERE code IN ('LEMBUR','JASA_LAYANAN');
CREATE TABLE monthly_amounts (
  period_year smallint NOT NULL CHECK (period_year BETWEEN 2000 AND 2100),
  period_month smallint NOT NULL CHECK (period_month BETWEEN 1 AND 12),
  employee_id bigint NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
  component_id bigint NOT NULL REFERENCES salary_components(id),
  amount bigint NOT NULL CHECK (amount > 0),
  PRIMARY KEY (period_year, period_month, employee_id, component_id)
);
-- Amounts typed as recurring before this change count for the current month only.
INSERT INTO monthly_amounts
SELECT extract(year FROM now() AT TIME ZONE 'Asia/Jakarta'),extract(month FROM now() AT TIME ZONE 'Asia/Jakarta'),
  c.employee_id,c.component_id,c.amount
FROM employee_components c JOIN salary_components s ON s.id=c.component_id WHERE s.monthly AND c.amount>0;
DELETE FROM employee_components WHERE component_id IN (SELECT id FROM salary_components WHERE monthly);
