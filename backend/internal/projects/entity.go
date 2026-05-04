package projects

type Project struct {
	ID        int64  `json:"id"`
	Name      string `json:"name"`
	SmtpUser  string `json:"smtp_user"`
	SmtpPass  string `json:"smtp_pass"`
	CreatedAt string `json:"created_at"`
}

type CreateProjectRequest struct {
	Name string `json:"name"`
}

type ProjectResponse struct {
	ID        int64  `json:"id"`
	Name      string `json:"name"`
	SmtpUser  string `json:"smtp_user"`
	SmtpPass  string `json:"smtp_pass"`
	CreatedAt string `json:"created_at"`
}

func (p *Project) ToResponse() *ProjectResponse {
	return &ProjectResponse{
		ID:        p.ID,
		Name:      p.Name,
		SmtpUser:  p.SmtpUser,
		SmtpPass:  p.SmtpPass,
		CreatedAt: p.CreatedAt,
	}
}
