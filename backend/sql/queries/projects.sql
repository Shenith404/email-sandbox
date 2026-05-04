-- name: CreateProject :one
INSERT INTO projects (name, smtp_user, smtp_pass)
VALUES ($1, $2, $3)
RETURNING *;

-- name: GetProjectByUser :one
SELECT * FROM projects WHERE smtp_user = $1;

-- name: ListProjects :many
SELECT * FROM projects ORDER BY created_at DESC;

-- name: DeleteProject :exec
DELETE FROM projects WHERE id = $1;