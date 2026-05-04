package main

import (
	"context"
	"fmt"
	"log"
	"net/http"
	"os"
	"os/signal"
	"syscall"

	"github.com/go-chi/chi/v5"
	chimw "github.com/go-chi/chi/v5/middleware"
	"github.com/joho/godotenv"
	"github.com/shenith404/email-sandbox/internal/config"
	"github.com/shenith404/email-sandbox/internal/emails"
	"github.com/shenith404/email-sandbox/internal/middleware"
	"github.com/shenith404/email-sandbox/internal/projects"
	"github.com/shenith404/email-sandbox/internal/store"
)

func main() {
	// Try loading .env from current directory, then parent. Don't fatally exit
	// if the file is missing — allow environment variables and defaults to work.
	if err := godotenv.Load(); err != nil {
		if err2 := godotenv.Load("../.env"); err2 != nil {
			log.Printf("No .env file found, continuing with environment: %v", err)
		}
	}

	cfg := config.Load()

	//create context
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()

	//Init Postgres
	pgStore, err := store.NewPostgresStore(ctx, cfg.Postgres)
	if err != nil {
		log.Fatalf("Failed to initialize Postgres store: %v", err)
	}
	defer pgStore.Close()

	// Init Repositories
	projectRepo := projects.NewPostgresRepository(pgStore.Pool)
	emailRepo := emails.NewPostgresRepository(pgStore.Pool)

	//Init Servieces

	//Init Handlers
	projectHandler := projects.NewHandler(projectRepo)
	emailHandler := emails.NewHandler(emailRepo)

	// Setup Router
	r := chi.NewRouter()

	// Global middleware
	r.Use(chimw.RequestID)
	r.Use(middleware.Logger)
	r.Use(middleware.Recovery)
	r.Use(middleware.CORS(middleware.DefaultCORSConfig()))

	// Health check
	r.Get("/health", func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusOK)
		w.Write([]byte(`{"status":"healthy"}`))
	})

	// API v1 routes

	r.Route("/api/v1", func(r chi.Router) {
		projectHandler.RegisterRoutes(r)
		emailHandler.RegisterRoutes(r)
	})

	// Create Server
	srv := &http.Server{
		Addr:         fmt.Sprintf("%s:%d", cfg.Server.Host, cfg.Server.Port),
		Handler:      r,
		ReadTimeout:  cfg.Server.ReadTimeout,
		WriteTimeout: cfg.Server.WriteTimeout,
		IdleTimeout:  cfg.Server.IdleTimeout,
	}

	// Start Server
	go func() {
		log.Printf("Server is running on %s:%d", cfg.Server.Host, cfg.Server.Port)
		if err := srv.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			log.Fatalf("Failed to start server: %v", err)
		}
	}()

	// Wait for shutdown signal
	quit := make(chan os.Signal, 1)
	signal.Notify(quit, syscall.SIGINT, syscall.SIGALRM)
	<-quit
	log.Println("Shutting down server...")

	//Cancel Context to stop any ongoing operations
	cancel()

	// Graceful shutdown with timeout
	shutdownCtx, shutdownCancel := context.WithTimeout(context.Background(), cfg.Server.ShutdownTimeout)
	defer shutdownCancel()

	if err := srv.Shutdown(shutdownCtx); err != nil {
		log.Fatalf("Server shutdown failed: %v", err)
	}

	log.Println("Server stopped gracefully")

}
