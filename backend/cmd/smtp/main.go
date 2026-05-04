package main

import (
	"context"
	"fmt"
	"log"
	"os"

	"github.com/joho/godotenv"
	"github.com/shenith404/email-sandbox/internal/config"
	"github.com/shenith404/email-sandbox/internal/store"
)

func main() {
	if err := godotenv.Load(); err != nil {
		if err2 := godotenv.Load("../.env"); err2 != nil {
			log.Printf("No .env file found, continuing with environment: %v", err)
		}
	}

	cfg := config.Load()
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()

	pgStore, err := store.NewPostgresStore(ctx, cfg.Postgres)
	if err != nil {
		log.Fatalf("Failed to initialize Postgres store: %v", err)
	}
	defer pgStore.Close()

	smtpAddr := os.Getenv("SMTP_ADDR")
	if smtpAddr == "" {
		smtpAddr = "0.0.0.0:2525"
	}

	server := New(smtpAddr, pgStore, nil)
	log.Printf("SMTP server is running on %s", smtpAddr)
	if err := server.ListenAndServe(); err != nil {
		log.Fatalf("Failed to start SMTP server: %v", err)
	}

	_ = fmt.Sprintf
}
