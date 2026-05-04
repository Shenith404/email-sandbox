-- name: InsertEmail :one
INSERT INTO emails (project_id, mail_from, rcpt_to, subject, html_body, text_body, raw_message)
VALUES ($1, $2, $3, $4, $5, $6, $7)
RETURNING *;

-- name: ListEmails :many
SELECT * FROM emails
WHERE project_id = $1
ORDER BY received_at DESC
LIMIT $2 OFFSET $3;

-- name: GetEmail :one
SELECT * FROM emails WHERE id = $1 AND project_id = $2;

-- name: MarkRead :exec
UPDATE emails SET is_read = TRUE WHERE id = $1;

-- name: DeleteEmail :exec
DELETE FROM emails WHERE id = $1 AND project_id = $2;

-- name: ClearInbox :exec
DELETE FROM emails WHERE project_id = $1;

-- name: CountEmails :one
SELECT COUNT(*) FROM emails WHERE project_id = $1;