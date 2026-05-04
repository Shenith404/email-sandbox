package projects

import (
	"errors"
	"net/http"
	"strconv"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5"
	"github.com/shenith404/email-sandbox/internal/common"
)

type Handler struct {
	repo Repository
}

func NewHandler(repo Repository) *Handler {
	return &Handler{repo: repo}
}

// register routes
func (h *Handler) RegisterRoutes(r chi.Router) {
	r.Post("/projects", h.CreateProject)
	r.Get("/projects/{id}", h.GetProjectByID)
	r.Get("/projects/smtp/{smtp_user}", h.GetProjectBySmtpUser)
	r.Get("/projects", h.ListProjects)
	r.Delete("/projects/{id}", h.DeleteProject)
}

func (h *Handler) CreateProject(w http.ResponseWriter, r *http.Request) {
	req, appErr := common.DecodeAndValidate(r, func(req *CreateProjectRequest, v *common.Validator) {
		v.Required(req.Name, "name")
		v.MaxLength(req.Name, 255, "name")

	})
	if appErr != nil {
		common.Err(w, appErr)
		return
	}

	project, err := h.repo.CreateProject(req.Name)
	if err != nil {
		common.HandleError(w, err)
		return
	}

	common.Created(w, project.ToResponse())
}

func (h *Handler) GetProjectByID(w http.ResponseWriter, r *http.Request) {
	id, err := parseIDParam(r, "id")
	if err != nil {
		common.BadRequest(w, err.Error())
		return
	}

	project, err := h.repo.GetProjectByID(id)
	if err != nil {
		if handleNotFound(w, err, "Project not found") {
			return
		}
		common.HandleError(w, err)
		return
	}

	common.OK(w, project.ToResponse())
}

func (h *Handler) GetProjectBySmtpUser(w http.ResponseWriter, r *http.Request) {
	smtpUser := chi.URLParam(r, "smtp_user")
	if smtpUser == "" {
		common.BadRequest(w, "SMTP user is required")
		return
	}

	project, err := h.repo.GetProjectBySmtpUser(smtpUser)
	if err != nil {
		if handleNotFound(w, err, "Project not found") {
			return
		}
		common.HandleError(w, err)
		return
	}

	common.OK(w, project.ToResponse())
}

func (h *Handler) ListProjects(w http.ResponseWriter, r *http.Request) {
	projects, err := h.repo.ListProjects()
	if err != nil {
		common.HandleError(w, err)
		return
	}

	items := make([]*ProjectResponse, 0, len(projects))
	for _, proj := range projects {
		items = append(items, proj.ToResponse())
	}

	common.OK(w, items)
}

func (h *Handler) DeleteProject(w http.ResponseWriter, r *http.Request) {
	id, err := parseIDParam(r, "id")
	if err != nil {
		common.BadRequest(w, err.Error())
		return
	}

	if err := h.repo.DeleteProject(id); err != nil {
		common.HandleError(w, err)
		return
	}

	common.NoContent(w)
}

func parseIDParam(r *http.Request, param string) (int64, error) {
	value := chi.URLParam(r, param)
	if value == "" {
		return 0, errors.New("ID is required")
	}

	id, err := strconv.ParseInt(value, 10, 64)
	if err != nil || id <= 0 {
		return 0, errors.New("Invalid ID")
	}

	return id, nil
}

func handleNotFound(w http.ResponseWriter, err error, message string) bool {
	if errors.Is(err, pgx.ErrNoRows) {
		common.NotFound(w, message)
		return true
	}
	return false
}
