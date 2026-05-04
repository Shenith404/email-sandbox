package store

import (
	"context"
	"fmt"
)

type Project struct {
	ID       int64
	Name     string
	SmtpUser string
	SmtpPass string
}

type InsertEmailParams struct {
	ProjectID  int64
	MailFrom   string
	RcptTo     []string
	Subject    *string
	HtmlBody   *string
	TextBody   *string
	RawMessage string
}

func (s *PostgresStore) GetProjectByUser(ctx context.Context, username string) (Project, error) {
	if s == nil || s.Pool == nil {
		return Project{}, fmt.Errorf("postgres store is not initialized")
	}

	var project Project
	err := s.Pool.QueryRow(ctx, `
		SELECT id, name, smtp_user, stmp_pass
		FROM projects
		WHERE smtp_user = $1
	`, username).Scan(&project.ID, &project.Name, &project.SmtpUser, &project.SmtpPass)
	if err != nil {
		return Project{}, err
	}

	return project, nil
}

func (s *PostgresStore) InsertEmail(ctx context.Context, params InsertEmailParams) error {
	if s == nil || s.Pool == nil {
		return fmt.Errorf("postgres store is not initialized")
	}

	_, err := s.Pool.Exec(ctx, `
		INSERT INTO emails (project_id, mail_from, rcpt_to, subject, html_body, text_body, raw_message)
		VALUES ($1, $2, $3, $4, $5, $6, $7)
	`, params.ProjectID, params.MailFrom, params.RcptTo, params.Subject, params.HtmlBody, params.TextBody, params.RawMessage)
	if err != nil {
		return err
	}

	return nil
}
