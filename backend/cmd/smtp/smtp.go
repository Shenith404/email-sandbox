package main

import (
	"bufio"
	"context"
	"encoding/base64"
	"fmt"
	"log"
	"net"
	"net/mail"
	"strconv"
	"strings"

	"github.com/jackc/pgx/v5/pgtype"
	"github.com/shenith404/email-sandbox/internal/db"
	"golang.org/x/crypto/bcrypt"
)

type Server struct {
	addr   string
	db     *db.Queries
	notify chan string // project_id that got a new email
}

func New(addr string, db *db.Queries, notify chan string) *Server {
	return &Server{addr: addr, db: db, notify: notify}
}

func (s *Server) ListenAndServe() error {
	ln, err := net.Listen("tcp", s.addr)
	if err != nil {
		return err
	}
	log.Printf("SMTP listening on %s", s.addr)
	for {
		conn, err := ln.Accept()
		if err != nil {
			continue
		}
		go s.handleConn(conn)
	}
}

func (s *Server) handleConn(conn net.Conn) {
	defer conn.Close()
	rw := bufio.NewReadWriter(bufio.NewReader(conn), bufio.NewWriter(conn))

	writeLine := func(line string) {
		fmt.Fprintf(rw, "%s\r\n", line)
		rw.Flush()
	}

	writeLine("220 mailsandbox ESMTP ready")

	var (
		projectID int64
		mailFrom  string
		rcptTo    []string
		authed    bool
	)

	for {
		line, err := rw.ReadString('\n')
		if err != nil {
			return
		}
		line = strings.TrimRight(line, "\r\n")
		cmd := strings.ToUpper(line)

		switch {
		case strings.HasPrefix(cmd, "EHLO") || strings.HasPrefix(cmd, "HELO"):
			writeLine("250-mailsandbox")
			writeLine("250-AUTH PLAIN")
			writeLine("250 OK")

		case strings.HasPrefix(cmd, "AUTH PLAIN"):
			// Inline: AUTH PLAIN <base64>
			parts := strings.SplitN(line, " ", 3)
			var encoded string
			if len(parts) == 3 {
				encoded = parts[2]
			} else {
				writeLine("334 ")
				encoded, _ = rw.ReadString('\n')
				encoded = strings.TrimRight(encoded, "\r\n")
			}

			decoded, err := base64.StdEncoding.DecodeString(encoded)
			if err != nil {
				writeLine("535 Auth failed")
				continue
			}
			// Format: \0username\0password
			fields := strings.Split(string(decoded), "\x00")
			if len(fields) < 3 {
				writeLine("535 Auth failed")
				continue
			}
			username, password := fields[1], fields[2]

			proj, err := s.db.GetProjectByUser(context.Background(), username)
			if err != nil || bcrypt.CompareHashAndPassword([]byte(proj.SmtpPass), []byte(password)) != nil {
				writeLine("535 Auth failed")
				continue
			}
			projectID = proj.ID
			authed = true
			writeLine("235 Auth OK")

		case strings.HasPrefix(cmd, "MAIL FROM:"):
			if !authed {
				writeLine("530 Auth required")
				continue
			}
			mailFrom = extractAngle(line)
			writeLine("250 OK")

		case strings.HasPrefix(cmd, "RCPT TO:"):
			rcptTo = append(rcptTo, extractAngle(line))
			writeLine("250 OK")

		case cmd == "DATA":
			writeLine("354 End data with <CR><LF>.<CR><LF>")
			var rawMsg strings.Builder
			for {
				dataLine, _ := rw.ReadString('\n')
				dataLine = strings.TrimRight(dataLine, "\r\n")
				if dataLine == "." {
					break
				}
				rawMsg.WriteString(dataLine + "\n")
			}
			s.storeEmail(projectID, mailFrom, strings.Join(rcptTo, ","), rawMsg.String())
			if s.notify != nil {
				s.notify <- strconv.FormatInt(projectID, 10)
			}
			mailFrom = ""
			rcptTo = nil
			writeLine("250 OK: queued")

		case cmd == "QUIT":
			writeLine("221 Bye")
			return

		case cmd == "RSET":
			mailFrom = ""
			rcptTo = nil
			writeLine("250 OK")

		default:
			writeLine("500 Unrecognized command")
		}
	}
}

func (s *Server) storeEmail(projectID int64, from string, to string, raw string) {
	msg, err := mail.ReadMessage(strings.NewReader(raw))
	var subject, htmlBody, textBody string
	if err == nil {
		subject = msg.Header.Get("Subject")
		// TODO: parse multipart body for html/text parts
		// For now, read the whole body as text
	}

	ctx := context.Background()
	params := db.InsertEmailParams{
		ProjectID:  projectID,
		MailFrom:   from,
		RcptTo:     to,
		Subject:    textValue(subject),
		HtmlBody:   textValue(htmlBody),
		TextBody:   textValue(textBody),
		RawMessage: raw,
	}
	if _, err := s.db.InsertEmail(ctx, params); err != nil {
		log.Printf("store email error: %v", err)
	}
}



func extractAngle(s string) string {
	start := strings.Index(s, "<")
	end := strings.Index(s, ">")
	if start < 0 || end < 0 || end <= start {
		return strings.TrimSpace(s)
	}
	return strings.TrimSpace(s[start+1 : end])
}

func textValue(value string) pgtype.Text {
	return pgtype.Text{String: value, Valid: value != ""}
}
