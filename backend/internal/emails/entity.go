package emails

type Email struct {
	ID         int64  `json:"id"`
	ProjectID  int64  `json:"project_id"`
	MailFrom   string `json:"mail_from"`
	RcptTo     string `json:"rcpt_to"`
	Subject    string `json:"subject"`
	HtmlBody   string `json:"html_body"`
	TextBody   string `json:"text_body"`
	RawMessage string `json:"raw_message"`
	IsRead     bool   `json:"is_read"`
	ReceivedAt string `json:"received_at"`
}

type EmailResponse struct {
	ID         int64  `json:"id"`
	ProjectID  int64  `json:"project_id"`
	MailFrom   string `json:"mail_from"`
	RcptTo     string `json:"rcpt_to"`
	Subject    string `json:"subject"`
	HtmlBody   string `json:"html_body"`
	TextBody   string `json:"text_body"`
	RawMessage string `json:"raw_message"`
	IsRead     bool   `json:"is_read"`
	ReceivedAt string `json:"received_at"`
}

func (e *Email) ToResponse() *EmailResponse {
	return &EmailResponse{
		ID:         e.ID,
		ProjectID:  e.ProjectID,
		MailFrom:   e.MailFrom,
		RcptTo:     e.RcptTo,
		Subject:    e.Subject,
		HtmlBody:   e.HtmlBody,
		TextBody:   e.TextBody,
		RawMessage: e.RawMessage,
		IsRead:     e.IsRead,
		ReceivedAt: e.ReceivedAt,
	}
}
