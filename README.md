# Klinik Al Fatih, payroll mockup

Static mockup of the payroll admin dashboard plus the database ERD, behind a single shared password.

- `public/boards/` the five dashboard screens (employees, edit employee, payroll, send payslips, payslip preview)
- `public/erd/` the database diagram
- `server.py` serves `public/` and asks for the password (Python 3, no dependencies)

## Run

```sh
PASSWORD='...' SESSION_SECRET="$(openssl rand -hex 32)" python3 server.py   # http://127.0.0.1:4567
```

`PASSWORD` and `SESSION_SECRET` are required. `HOST` and `PORT` are optional. Keep them in a `.env` that is not committed.

## Deployed

Runs on the VM as the systemd unit `klinik-payroll-mock`, listening on `127.0.0.1:4567`, with the env file at `/opt/klinik-alfatih-payroll-mock/.env`.
