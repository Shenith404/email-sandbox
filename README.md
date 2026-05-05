# Email Sandbox

Local email sandbox with a Go API, SMTP server, React UI, and Postgres.

## Quick start (Docker)

1. Optional: create a local env file.
   - `cp .env.example .env`
   - Edit values as needed.
2. `docker compose up --build`
3. Open `http://localhost:5173`

> Note: Containers connect to Postgres using the `postgres` service name. Your local `.env` can keep `POSTGRES_HOST=localhost` for non-Docker usage.

## Services and ports

- Frontend: `http://localhost:5173`
- API: `http://localhost:8080` (health: `/health`)
- SMTP: `localhost:2525`
- Postgres: `localhost:5432`

## Migrations

Goose runs automatically on `docker compose up`. To re-run migrations:

```
docker compose run --rm migrate
```

## Send a test email

1. Create a project in the UI and copy `smtp_user` + `smtp_pass`.
2. Run the test sender:

PowerShell:

```
$env:SMTP_HOST="127.0.0.1"
$env:SMTP_PORT="2525"
$env:SMTP_USER="your_user"
$env:SMTP_PASS="your_pass"
node .\send-test-email.js
```

From `test-email-sender/`:

```
node .\send-test-email.js
```
