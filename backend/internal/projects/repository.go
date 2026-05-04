package projects

import (
	"context"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/shenith404/email-sandbox/internal/db"
	"golang.org/x/crypto/bcrypt"
)

type Repository interface {
	CreateProject(name string) (*Project, error)
	GetProjectByID(id int64) (*Project, error)
	GetProjectBySmtpUser(smtpUser string) (*Project, error)
	ListProjects() ([]*Project, error)
	DeleteProject(id int64) error
}

type PostgresRepository struct {
	pool *pgxpool.Pool
}

func NewPostgresRepository(pool *pgxpool.Pool) *PostgresRepository {
	return &PostgresRepository{pool: pool}
}

func (r *PostgresRepository) CreateProject(name string) (*Project, error) {
	password := uuid.New().String()[:16] // Generate a random 16-character password
	hash, err := bcrypt.GenerateFromPassword([]byte(password), 12)
	if err != nil {
		return nil, err
	}
	username := "proj_" + uuid.New().String()[:8]

	queries := db.New(r.pool)
	proj, err := queries.CreateProject(context.Background(), db.CreateProjectParams{
		Name:     name,
		SmtpUser: username,
		SmtpPass: string(hash),
	})
	if err != nil {
		return nil, err
	}

	created := toProject(proj)
	created.SmtpPass = password
	return created, nil
}

func (r *PostgresRepository) GetProjectByID(id int64) (*Project, error) {
	const query = `SELECT id, name, smtp_user, smtp_pass, created_at FROM projects WHERE id = $1`
	row := r.pool.QueryRow(context.Background(), query, id)

	var proj db.Project
	if err := row.Scan(&proj.ID, &proj.Name, &proj.SmtpUser, &proj.SmtpPass, &proj.CreatedAt); err != nil {
		return nil, err
	}
	return toProject(proj), nil
}

func (r *PostgresRepository) GetProjectBySmtpUser(smtpUser string) (*Project, error) {
	queries := db.New(r.pool)
	proj, err := queries.GetProjectByUser(context.Background(), smtpUser)
	if err != nil {
		return nil, err
	}
	return toProject(proj), nil
}

func (r *PostgresRepository) ListProjects() ([]*Project, error) {
	queries := db.New(r.pool)
	projects, err := queries.ListProjects(context.Background())
	if err != nil {
		return nil, err
	}

	items := make([]*Project, 0, len(projects))
	for _, proj := range projects {
		items = append(items, toProject(proj))
	}
	return items, nil
}

func (r *PostgresRepository) DeleteProject(id int64) error {
	queries := db.New(r.pool)
	return queries.DeleteProject(context.Background(), id)
}

func toProject(proj db.Project) *Project {
	return &Project{
		ID:        proj.ID,
		Name:      proj.Name,
		SmtpUser:  proj.SmtpUser,
		SmtpPass:  "",
		CreatedAt: formatTimestamptz(proj.CreatedAt),
	}
}

func formatTimestamptz(value pgtype.Timestamptz) string {
	if !value.Valid {
		return ""
	}
	return value.Time.UTC().Format(time.RFC3339Nano)
}
