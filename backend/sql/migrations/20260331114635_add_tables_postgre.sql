-- +goose Up
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS projects (
    id BIGINT PRIMARY KEY ,
    name TEXT NOT NULL,
    smtp_user TEXT NOT NULL UNIQUE,
    smtp_pass TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
)
;
CREATE TABLE IF NOT EXISTS emails (
    id BIGINT PRIMARY KEY,
    project_id BIGINT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    mail_from TEXT NOT NULL,
    rcpt_to TEXT NOT NULL,
    subject TEXT,
    html_body TEXT,
    text_body TEXT,
    raw_message TEXT NOT NULL,
    is_read BOOLEAN NOT NULL DEFAULT FALSE,
    received_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
)

;

CREATE INDEX IF NOT EXISTS idx_emails_project ON emails(project_id, received_at DESC);

CREATE TABLE attachments (
    id BIGINT PRIMARY KEY,
    email_id BIGINT NOT NULL REFERENCES emails(id) ON DELETE CASCADE,
    filename TEXT NOT NULL,
    content_type TEXT NOT NULL,
    size_bytes BIGINT NOT NULL,
    date BYTEA NOT NULL
)

;





-- +goose Down
DROP TABLE IF EXISTS projects;
DROP TABLE IF EXISTS emails;
DROP TABLE IF EXISTS attachments;
