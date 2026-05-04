package emails

import (
	"context"
	"time"

	"github.com/jackc/pgx/v5/pgtype"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/shenith404/email-sandbox/internal/db"
)

type Repository interface {
	ListEmails(projectID int64, limit, offset int32) ([]*Email, error)
	CountEmails(projectID int64) (int64, error)
	GetEmail(projectID, id int64) (*Email, error)
	DeleteEmail(projectID, id int64) error
	ClearInbox(projectID int64) error
	MarkRead(id int64) error
}

type PostgresRepository struct {
	pool *pgxpool.Pool
}

func NewPostgresRepository(pool *pgxpool.Pool) *PostgresRepository {
	return &PostgresRepository{pool: pool}
}

func (r *PostgresRepository) ListEmails(projectID int64, limit, offset int32) ([]*Email, error) {
	queries := db.New(r.pool)
	items, err := queries.ListEmails(context.Background(), db.ListEmailsParams{
		ProjectID: projectID,
		Limit:     limit,
		Offset:    offset,
	})
	if err != nil {
		return nil, err
	}

	result := make([]*Email, 0, len(items))
	for _, item := range items {
		result = append(result, toEmail(item))
	}
	return result, nil
}

func (r *PostgresRepository) CountEmails(projectID int64) (int64, error) {
	queries := db.New(r.pool)
	return queries.CountEmails(context.Background(), projectID)
}

func (r *PostgresRepository) GetEmail(projectID, id int64) (*Email, error) {
	queries := db.New(r.pool)
	item, err := queries.GetEmail(context.Background(), db.GetEmailParams{
		ID:        id,
		ProjectID: projectID,
	})
	if err != nil {
		return nil, err
	}
	return toEmail(item), nil
}

func (r *PostgresRepository) DeleteEmail(projectID, id int64) error {
	queries := db.New(r.pool)
	return queries.DeleteEmail(context.Background(), db.DeleteEmailParams{
		ID:        id,
		ProjectID: projectID,
	})
}

func (r *PostgresRepository) ClearInbox(projectID int64) error {
	queries := db.New(r.pool)
	return queries.ClearInbox(context.Background(), projectID)
}

func (r *PostgresRepository) MarkRead(id int64) error {
	queries := db.New(r.pool)
	return queries.MarkRead(context.Background(), id)
}

func toEmail(item db.Email) *Email {
	return &Email{
		ID:         item.ID,
		ProjectID:  item.ProjectID,
		MailFrom:   item.MailFrom,
		RcptTo:     item.RcptTo,
		Subject:    textToString(item.Subject),
		HtmlBody:   textToString(item.HtmlBody),
		TextBody:   textToString(item.TextBody),
		RawMessage: item.RawMessage,
		IsRead:     item.IsRead,
		ReceivedAt: formatTimestamptz(item.ReceivedAt),
	}
}

func textToString(value pgtype.Text) string {
	if !value.Valid {
		return ""
	}
	return value.String
}

func formatTimestamptz(value pgtype.Timestamptz) string {
	if !value.Valid {
		return ""
	}
	return value.Time.UTC().Format(time.RFC3339Nano)
}
